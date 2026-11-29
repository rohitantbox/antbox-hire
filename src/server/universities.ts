import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, cohorts, roles, universities, universityContacts, universityNotes } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";
import { normaliseEmail, normaliseMobile, normaliseUrl } from "@/lib/rules";
import { todayIST } from "@/lib/dates";
import { is, OPEN_COHORT, type UniversityStage } from "@/lib/values";
import { audit, diff } from "./audit";
import { nextCode } from "./codes";
import { HireError } from "./errors";
import { emptyFunnel, funnels, listCohorts, planOf } from "./cohorts";

const txt = (v: unknown, max = 200) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const int = (v: unknown, max = 1_000_000) => {
  const s = String(v ?? "").replace(/[,\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  if (!Number.isInteger(n) || n < 0 || n > max) throw new HireError("Check the numbers: whole numbers only.");
  return n;
};
const isoDate = (v: unknown) => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

function need(viewer: Viewer) {
  if (!can(viewer, "universities.edit")) throw new HireError("Only university relations and admins change universities.");
}

function readUniversity(raw: Record<string, unknown>) {
  const name = txt(raw.name, 160);
  if (!name) throw new HireError("Check the highlighted fields.", { name: "The university's name." });
  const stage = String(raw.stage || "INTRO") as UniversityStage;
  if (!is.universityStage(stage)) throw new HireError("Pick a stage.");
  const tierRaw = txt(raw.tier, 1);
  const tier = tierRaw ? Number(tierRaw) : null;
  const website = txt(raw.website, 200);
  const mouUrl = txt(raw.mouUrl, 300);
  return {
    name,
    city: txt(raw.city, 80),
    state: txt(raw.state, 80),
    tier: tier && [1, 2, 3].includes(tier) ? tier : null,
    stage,
    ownerId: txt(raw.ownerId) ?? null,
    website: website ? normaliseUrl(website) : null,
    mouUrl: mouUrl ? normaliseUrl(mouUrl) : null,
    mouSignedOn: isoDate(raw.mouSignedOn),
    mouRenewsOn: isoDate(raw.mouRenewsOn),
    studentPool: int(raw.studentPool),
    nextStep: txt(raw.nextStep, 200),
    nextStepOn: isoDate(raw.nextStepOn),
    notes: txt(raw.notes, 4000),
  };
}

export async function createUniversity(viewer: Viewer, raw: Record<string, unknown>) {
  need(viewer);
  const v = readUniversity(raw);
  const [clash] = await db.select({ code: universities.code }).from(universities).where(eq(sql`lower(${universities.name})`, v.name.toLowerCase())).limit(1);
  if (clash) throw new HireError(`${v.name} is already here (${clash.code}).`, { name: "Already added." });
  return db.transaction(async (tx) => {
    const code = await nextCode("U", 3, tx);
    const [row] = await tx.insert(universities).values({ ...v, code, createdById: viewer.id }).returning();
    await audit({ actorId: viewer.id, action: "university.create", entity: "university", entityId: row.id, changes: diff(null, { name: v.name, stage: v.stage }) }, tx);
    return row;
  });
}

export async function updateUniversity(viewer: Viewer, id: string, raw: Record<string, unknown>) {
  need(viewer);
  const [before] = await db.select().from(universities).where(eq(universities.id, id)).limit(1);
  if (!before) throw new HireError("That university no longer exists.");
  const v = readUniversity(raw);
  await db.transaction(async (tx) => {
    await tx.update(universities).set(v).where(eq(universities.id, id));
    await audit({ actorId: viewer.id, action: "university.update", entity: "university", entityId: id, changes: diff(before as unknown as Record<string, unknown>, v) }, tx);
  });
}

export async function setUniversityStage(viewer: Viewer, id: string, stage: unknown) {
  need(viewer);
  if (!is.universityStage(stage)) throw new HireError("Pick a stage.");
  const [before] = await db.select({ stage: universities.stage }).from(universities).where(eq(universities.id, id)).limit(1);
  if (!before) throw new HireError("That university no longer exists.");
  await db.transaction(async (tx) => {
    await tx.update(universities).set({ stage }).where(eq(universities.id, id));
    await audit({ actorId: viewer.id, action: "university.stage", entity: "university", entityId: id, changes: { stage: { from: before.stage, to: stage } } }, tx);
  });
}

export async function saveContact(viewer: Viewer, universityId: string, raw: Record<string, unknown>, contactId?: string) {
  need(viewer);
  const name = txt(raw.name, 120);
  if (!name) throw new HireError("Check the highlighted fields.", { name: "Their name." });
  const role = String(raw.role || "TPO");
  if (!is.contactRole(role)) throw new HireError("Pick their role.");
  const values = {
    name,
    role,
    title: txt(raw.title, 120),
    email: normaliseEmail(txt(raw.email)),
    phone: normaliseMobile(txt(raw.phone, 40)) ?? txt(raw.phone, 40),
    isPrimary: raw.isPrimary === "on",
    lastSpokeOn: isoDate(raw.lastSpokeOn),
    notes: txt(raw.notes, 1000),
  };
  await db.transaction(async (tx) => {
    if (values.isPrimary) await tx.update(universityContacts).set({ isPrimary: false }).where(eq(universityContacts.universityId, universityId));
    if (contactId) await tx.update(universityContacts).set(values).where(and(eq(universityContacts.id, contactId), eq(universityContacts.universityId, universityId)));
    else await tx.insert(universityContacts).values({ ...values, universityId });
    await audit({ actorId: viewer.id, action: contactId ? "university_contact.update" : "university_contact.create", entity: "university", entityId: universityId, changes: { contact: { from: null, to: name } } }, tx);
  });
}

export async function removeContact(viewer: Viewer, universityId: string, contactId: string) {
  need(viewer);
  await db.transaction(async (tx) => {
    await tx.delete(universityContacts).where(and(eq(universityContacts.id, contactId), eq(universityContacts.universityId, universityId)));
    await audit({ actorId: viewer.id, action: "university_contact.delete", entity: "university", entityId: universityId }, tx);
  });
}

/** Log a conversation; optionally set the next step at the same time (the usual case). */
export async function logNote(viewer: Viewer, universityId: string, raw: Record<string, unknown>) {
  need(viewer);
  const body = txt(raw.body, 4000);
  if (!body) throw new HireError("Check the highlighted fields.", { body: "What was said or agreed?" });
  const kind = String(raw.kind || "NOTE");
  if (!is.noteKind(kind)) throw new HireError("Pick what kind of touch it was.");
  const happenedOn = isoDate(raw.happenedOn) ?? todayIST();
  const nextStep = txt(raw.nextStep, 200);
  const nextStepOn = isoDate(raw.nextStepOn);
  await db.transaction(async (tx) => {
    const cohortId = txt(raw.cohortId) ?? null;
    await tx.insert(universityNotes).values({ universityId, cohortId, kind, body, happenedOn, byId: viewer.id });
    // The next step lands on the cohort the touch was about, otherwise on the account.
    if (nextStep || nextStepOn) {
      if (cohortId) await tx.update(cohorts).set({ nextStep, nextStepOn }).where(and(eq(cohorts.id, cohortId), eq(cohorts.universityId, universityId)));
      else await tx.update(universities).set({ nextStep, nextStepOn }).where(eq(universities.id, universityId));
    }
    const contactId = txt(raw.contactId);
    if (contactId) await tx.update(universityContacts).set({ lastSpokeOn: happenedOn }).where(and(eq(universityContacts.id, contactId), eq(universityContacts.universityId, universityId)));
    await audit({ actorId: viewer.id, action: "university.note", entity: "university", entityId: universityId, changes: { note: { from: null, to: kind } } }, tx);
  });
}

// ── Reading ─────────────────────────────────────────────────────────────

/** Every account with its relationship, its open cohorts and the plan their targets add up to. */
export async function listUniversities(viewer: Viewer, cycle?: string | null) {
  if (!can(viewer, "universities.view")) return [];
  const [rows, all] = await Promise.all([db.select().from(universities).orderBy(asc(universities.name)), listCohorts(viewer, { cycle })]);
  const f = await funnels("university", rows.map((r) => r.id));
  return rows.map((u) => {
    const mine = all.filter((c) => c.universityId === u.id);
    const open = mine.filter((c) => OPEN_COHORT.includes(c.stage));
    const nextDrive = open.map((c) => c.driveOn).filter((d): d is string => !!d && d >= todayIST()).sort()[0] ?? null;
    return { ...u, funnel: f.get(u.id) ?? emptyFunnel(), cohorts: mine, openCohorts: open.length, plan: planOf(mine), nextDrive };
  });
}

export async function getUniversity(viewer: Viewer, id: string) {
  if (!can(viewer, "universities.view")) return null;
  const [u] = await db.select().from(universities).where(eq(universities.id, id)).limit(1);
  if (!u) return null;
  const [contacts, notes, list, people] = await Promise.all([
    db.select().from(universityContacts).where(eq(universityContacts.universityId, id)).orderBy(desc(universityContacts.isPrimary), asc(universityContacts.name)),
    db
      .select({ n: universityNotes, cohortName: cohorts.name })
      .from(universityNotes)
      .leftJoin(cohorts, eq(cohorts.id, universityNotes.cohortId))
      .where(eq(universityNotes.universityId, id))
      .orderBy(desc(universityNotes.happenedOn), desc(universityNotes.createdAt))
      .limit(100),
    listCohorts(viewer, { universityId: id }),
    db
      .select({ id: candidates.id, code: candidates.code, name: candidates.fullName, gradYear: candidates.gradYear, erasedAt: candidates.erasedAt, stage: applications.stage, roleCode: roles.code })
      .from(candidates)
      .leftJoin(applications, eq(applications.candidateId, candidates.id))
      .leftJoin(roles, eq(roles.id, applications.roleId))
      .where(eq(candidates.universityId, id))
      .orderBy(desc(candidates.createdAt))
      .limit(200),
  ]);
  const uf = await funnels("university", [id]);
  return { u, contacts, notes, cohorts: list, people, funnel: uf.get(id) ?? emptyFunnel(), plan: planOf(list) };
}

export async function universityPicker() {
  return db.select({ id: universities.id, name: universities.name, city: universities.city }).from(universities).orderBy(asc(universities.name));
}

/** Drives coming up, and account and cohort next steps that are due. For Today. */
export async function campusAgenda(viewer: Viewer, withinDays = 14) {
  if (!can(viewer, "universities.view")) return { drives: [], followUps: [] };
  const today = todayIST();
  const until = new Date(Date.now() + withinDays * 86_400_000).toISOString().slice(0, 10);
  const [drives, accounts, opps] = await Promise.all([
    db
      .select({ c: cohorts, uniName: universities.name })
      .from(cohorts)
      .innerJoin(universities, eq(universities.id, cohorts.universityId))
      .where(and(inArray(cohorts.stage, ["COMMITTED", "DRIVE"]), sql`${cohorts.driveOn} between ${today} and ${until}`))
      .orderBy(cohorts.driveOn),
    db
      .select()
      .from(universities)
      .where(and(sql`${universities.nextStepOn} <= ${until}`, sql`${universities.stage} <> 'PAUSED'`)),
    db
      .select({ c: cohorts, uniName: universities.name })
      .from(cohorts)
      .innerJoin(universities, eq(universities.id, cohorts.universityId))
      .where(and(sql`${cohorts.nextStepOn} <= ${until}`, inArray(cohorts.stage, OPEN_COHORT))),
  ]);
  const followUps = [
    ...accounts.map((u) => ({ key: u.id, href: `/universities/${u.id}`, title: u.name, step: u.nextStep, on: u.nextStepOn! })),
    ...opps.map(({ c, uniName }) => ({ key: c.id, href: `/cohorts/${c.id}`, title: `${c.name} · ${uniName}`, step: c.nextStep, on: c.nextStepOn! })),
  ].sort((a, b) => a.on.localeCompare(b.on));
  return { drives, followUps };
}
