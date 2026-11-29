import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, cohorts, roles, tracks, universities, universityNotes } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";
import { canMoveCohort, cohortPlan, headcountFromCohorts } from "@/lib/rules";
import { todayIST } from "@/lib/dates";
import { COHORT_LOST_REASONS, COHORT_PROBABILITY, COHORT_STAGES, is, OPEN_COHORT, type ApplicationStage, type CohortStage, type DriveMode } from "@/lib/values";
import { audit, diff } from "./audit";
import { nextCode } from "./codes";
import { HireError } from "./errors";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type CohortRow = typeof cohorts.$inferSelect;

const txt = (v: unknown, max = 200) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const int = (v: unknown, field: string, max = 100_000) => {
  const s = String(v ?? "").replace(/[,\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  if (!Number.isInteger(n) || n < 0 || n > max) throw new HireError("Check the highlighted fields.", { [field]: "A whole number." });
  return n;
};
const isoDate = (v: unknown) => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

function need(viewer: Viewer) {
  if (!can(viewer, "universities.edit")) throw new HireError("Only university relations and admins change cohorts.");
}

function readCohort(raw: Record<string, unknown>, before?: CohortRow) {
  const errors: Record<string, string> = {};
  const name = txt(raw.name, 120);
  if (!name) errors.name = "Name it, e.g. 'SDE, Jan 2027'.";
  const cycle = txt(raw.cycle, 60);
  if (!cycle) errors.cycle = "Which hiring cycle, e.g. '2027 placements'.";
  const target = int(raw.target, "target", 2000);
  if (!target) errors.target = "How many we aim to hire from it.";
  const stage = String(raw.stage || before?.stage || "IDENTIFIED") as CohortStage;
  if (!is.cohortStage(stage)) errors.stage = "Pick a stage.";
  const mode = String(raw.mode || "ON_CAMPUS") as DriveMode;
  if (!is.driveMode(mode)) errors.mode = "Pick how it runs.";
  const probRaw = txt(raw.probability, 3);
  const probability = probRaw === null ? null : Number(probRaw);
  if (probability !== null && (!Number.isInteger(probability) || probability < 0 || probability > 100)) errors.probability = "0 to 100.";
  if (stage === "LOST" && !txt(raw.lostReason) && !before?.lostReason) errors.lostReason = "Why it didn't happen.";
  if (Object.keys(errors).length) throw new HireError("Check the highlighted fields.", errors);
  // Probability follows the stage unless someone set it by hand (and the stage didn't change).
  const stageChanged = !before || before.stage !== stage;
  return {
    name: name!,
    cycle: cycle!,
    trackId: txt(raw.trackId) ?? null,
    roleId: txt(raw.roleId) ?? null,
    stage,
    target: target!,
    probability: stage === "WON" || stage === "LOST" ? COHORT_PROBABILITY[stage] : probability !== null && !(stageChanged && before && probability === before.probability) ? probability : COHORT_PROBABILITY[stage],
    mode,
    driveOn: isoDate(raw.driveOn),
    joinBy: isoDate(raw.joinBy),
    ownerId: txt(raw.ownerId) ?? null,
    registered: int(raw.registered, "registered"),
    appeared: int(raw.appeared, "appeared"),
    nextStep: txt(raw.nextStep, 200),
    nextStepOn: isoDate(raw.nextStepOn),
    lostReason: stage === "LOST" ? (txt(raw.lostReason, 40) ?? before?.lostReason ?? null) : null,
    closedOn: stage === "WON" || stage === "LOST" ? (before?.closedOn && (before.stage === "WON" || before.stage === "LOST") ? before.closedOn : todayIST()) : null,
    notes: txt(raw.notes, 4000),
  };
}

/** A role whose headcount comes from its cohorts follows their targets. Run inside the same transaction. */
async function syncRoleHeadcount(roleIds: (string | null | undefined)[], tx: Tx) {
  for (const id of new Set(roleIds.filter((x): x is string => !!x))) {
    const [r] = await tx.select({ from: roles.headcountFromCohorts }).from(roles).where(eq(roles.id, id)).limit(1);
    if (!r?.from) continue;
    const list = await tx.select({ stage: cohorts.stage, target: cohorts.target }).from(cohorts).where(eq(cohorts.roleId, id));
    const headcount = headcountFromCohorts(list);
    const [{ hired }] = await tx.select({ hired: sql<number>`count(*)::int` }).from(applications).where(and(eq(applications.roleId, id), eq(applications.stage, "HIRED")));
    const [role] = await tx.select({ status: roles.status }).from(roles).where(eq(roles.id, id)).limit(1);
    // A bigger target reopens a filled role; reaching it fills an open one.
    const status = role?.status === "FILLED" && hired < headcount ? "OPEN" : role?.status === "OPEN" && hired >= headcount ? "FILLED" : role?.status;
    await tx.update(roles).set({ headcount, ...(status ? { status } : {}) }).where(eq(roles.id, id));
  }
}

export async function createCohort(viewer: Viewer, universityId: string, raw: Record<string, unknown>) {
  need(viewer);
  const v = readCohort(raw);
  return db.transaction(async (tx) => {
    const code = await nextCode("CH", 3, tx);
    const [row] = await tx.insert(cohorts).values({ ...v, code, universityId, ownerId: v.ownerId ?? viewer.id, createdById: viewer.id }).returning();
    await syncRoleHeadcount([row.roleId], tx);
    await audit({ actorId: viewer.id, action: "cohort.create", entity: "cohort", entityId: row.id, changes: diff(null, { code, name: v.name, stage: v.stage, target: v.target }) }, tx);
    return row;
  });
}

export async function updateCohort(viewer: Viewer, id: string, raw: Record<string, unknown>) {
  need(viewer);
  const [before] = await db.select().from(cohorts).where(eq(cohorts.id, id)).limit(1);
  if (!before) throw new HireError("That cohort no longer exists.");
  const v = readCohort(raw, before);
  if (v.stage !== before.stage && !canMoveCohort(before.stage, v.stage)) throw new HireError(`Can't go from ${COHORT_STAGES[before.stage]} to ${COHORT_STAGES[v.stage]}.`);
  await db.transaction(async (tx) => {
    await tx.update(cohorts).set(v).where(eq(cohorts.id, id));
    await syncRoleHeadcount([before.roleId, v.roleId], tx);
    await audit({ actorId: viewer.id, action: "cohort.update", entity: "cohort", entityId: id, changes: diff(before as unknown as Record<string, unknown>, v) }, tx);
  });
}

/** Move a cohort along its pipeline (the stage buttons). Lost needs a reason. */
export async function moveCohort(viewer: Viewer, id: string, to: unknown, lostReason?: unknown) {
  need(viewer);
  if (!is.cohortStage(to)) throw new HireError("Pick a stage.");
  const [before] = await db.select().from(cohorts).where(eq(cohorts.id, id)).limit(1);
  if (!before) throw new HireError("That cohort no longer exists.");
  if (!canMoveCohort(before.stage, to)) throw new HireError(`Can't go from ${COHORT_STAGES[before.stage]} to ${COHORT_STAGES[to]}.`);
  const reason = txt(lostReason, 40);
  if (to === "LOST" && !(reason && reason in COHORT_LOST_REASONS)) throw new HireError("Pick why it didn't happen.", { lostReason: "Pick a reason." });
  const closing = to === "WON" || to === "LOST";
  await db.transaction(async (tx) => {
    await tx
      .update(cohorts)
      .set({ stage: to, probability: COHORT_PROBABILITY[to], closedOn: closing ? todayIST() : null, lostReason: to === "LOST" ? reason : null })
      .where(eq(cohorts.id, id));
    await syncRoleHeadcount([before.roleId], tx);
    await audit({ actorId: viewer.id, action: "cohort.stage", entity: "cohort", entityId: id, changes: { stage: { from: before.stage, to } } }, tx);
  });
}

// ── Reading ─────────────────────────────────────────────────────────────

export type Funnel = { candidates: number; screened: number; interviewed: number; offered: number; hired: number };
export const emptyFunnel = (): Funnel => ({ candidates: 0, screened: 0, interviewed: 0, offered: 0, hired: 0 });
const REACHED: Record<keyof Omit<Funnel, "candidates">, ApplicationStage[]> = {
  screened: ["SCREENING", "ASSIGNMENT", "INTERVIEW", "OFFER", "HIRED"],
  interviewed: ["INTERVIEW", "OFFER", "HIRED"],
  offered: ["OFFER", "HIRED"],
  hired: ["HIRED"],
};

/**
 * How far people got, per university (by the candidate's university) or per cohort (by the application's cohort, or
 * the candidate's when the application has none). Each person counts once, at the furthest they reached.
 */
export async function funnels(by: "university" | "cohort", ids: string[]) {
  const out = new Map<string, Funnel>();
  if (!ids.length) return out;
  const key = by === "university" ? candidates.universityId : sql<string>`coalesce(${applications.cohortId}, ${candidates.cohortId})`;
  const rows = await db
    .select({ key, candidateId: candidates.id, furthest: applications.furthestStage, stage: applications.stage })
    .from(candidates)
    .leftJoin(applications, eq(applications.candidateId, candidates.id))
    .where(by === "university" ? inArray(candidates.universityId, ids) : sql`coalesce(${applications.cohortId}, ${candidates.cohortId}) in ${ids}`);
  const seen = new Map<string, Map<string, ApplicationStage[]>>();
  for (const r of rows) {
    if (!r.key) continue;
    const m = seen.get(r.key) ?? new Map<string, ApplicationStage[]>();
    const list = m.get(r.candidateId) ?? [];
    if (r.furthest) list.push(r.stage === "HIRED" ? "HIRED" : r.furthest);
    m.set(r.candidateId, list);
    seen.set(r.key, m);
  }
  for (const [k, m] of seen) {
    const f = emptyFunnel();
    for (const stages of m.values()) {
      f.candidates++;
      for (const x of Object.keys(REACHED) as (keyof typeof REACHED)[]) if (stages.some((s) => REACHED[x].includes(s))) f[x]++;
    }
    out.set(k, f);
  }
  return out;
}

export type CohortCard = CohortRow & { universityName: string; trackName: string | null; roleCode: string | null; roleTitle: string | null; funnel: Funnel };

/** Every cohort, with its account, track, role and funnel. Filter by cycle, university or stage. */
export async function listCohorts(viewer: Viewer, f: { id?: string; cycle?: string | null; universityId?: string; open?: boolean } = {}): Promise<CohortCard[]> {
  if (!can(viewer, "universities.view")) return [];
  const rows = await db
    .select({ c: cohorts, universityName: universities.name, trackName: tracks.name, roleCode: roles.code, roleTitle: roles.title })
    .from(cohorts)
    .innerJoin(universities, eq(universities.id, cohorts.universityId))
    .leftJoin(tracks, eq(tracks.id, cohorts.trackId))
    .leftJoin(roles, eq(roles.id, cohorts.roleId))
    .where(and(f.id ? eq(cohorts.id, f.id) : undefined, f.cycle ? eq(cohorts.cycle, f.cycle) : undefined, f.universityId ? eq(cohorts.universityId, f.universityId) : undefined, f.open ? inArray(cohorts.stage, OPEN_COHORT) : undefined))
    .orderBy(sql`${cohorts.joinBy} asc nulls last`, asc(cohorts.name));
  const fun = await funnels("cohort", rows.map((r) => r.c.id));
  return rows.map((r) => ({ ...r.c, universityName: r.universityName, trackName: r.trackName, roleCode: r.roleCode, roleTitle: r.roleTitle, funnel: fun.get(r.c.id) ?? emptyFunnel() }));
}

export async function getCohort(viewer: Viewer, id: string) {
  if (!can(viewer, "universities.view")) return null;
  const [card] = await listCohorts(viewer, { id });
  if (!card) return null;
  const [people, notes] = await Promise.all([
    db
      .select({ id: candidates.id, code: candidates.code, name: candidates.fullName, erasedAt: candidates.erasedAt, appId: applications.id, stage: applications.stage, roleCode: roles.code })
      .from(candidates)
      .leftJoin(applications, eq(applications.candidateId, candidates.id))
      .leftJoin(roles, eq(roles.id, applications.roleId))
      .where(sql`coalesce(${applications.cohortId}, ${candidates.cohortId}) = ${id}`)
      .orderBy(desc(applications.stageChangedAt))
      .limit(300),
    db.select().from(universityNotes).where(eq(universityNotes.cohortId, id)).orderBy(desc(universityNotes.happenedOn), desc(universityNotes.createdAt)).limit(100),
  ]);
  return { c: card, people, notes, plan: cohortPlan([{ stage: card.stage, target: card.target, probability: card.probability, hired: card.funnel.hired }]) };
}

/** The cycles in use: the ones still being worked first (soonest joining first), then finished ones, newest first. */
export async function cycles() {
  const rows = await db
    .select({
      cycle: cohorts.cycle,
      open: sql<number>`count(*) filter (where ${cohorts.stage} in ('IDENTIFIED','TALKING','PROPOSAL','COMMITTED','DRIVE'))::int`,
      first: sql<string | null>`min(${cohorts.joinBy})`,
      last: sql<string | null>`max(coalesce(${cohorts.joinBy}, ${cohorts.createdAt}::date))`,
    })
    .from(cohorts)
    .groupBy(cohorts.cycle);
  return rows
    .sort((a, b) => Number(b.open > 0) - Number(a.open > 0) || (a.open ? (a.first ?? "9999").localeCompare(b.first ?? "9999") : (b.last ?? "").localeCompare(a.last ?? "")))
    .map((r) => r.cycle);
}

/** The plan for a set of cohorts (one cycle, one university, one role…). */
export function planOf(list: CohortCard[]) {
  return cohortPlan(list.map((c) => ({ stage: c.stage, target: c.target, probability: c.probability, hired: c.funnel.hired })));
}

/** Cohorts for pickers (candidates, applications): the ones still taking people. */
export async function cohortPicker(universityId?: string | null) {
  return db
    .select({ id: cohorts.id, code: cohorts.code, name: cohorts.name, universityId: cohorts.universityId, universityName: universities.name, roleId: cohorts.roleId })
    .from(cohorts)
    .innerJoin(universities, eq(universities.id, cohorts.universityId))
    .where(and(universityId ? eq(cohorts.universityId, universityId) : undefined, inArray(cohorts.stage, [...OPEN_COHORT, "WON"])))
    .orderBy(desc(cohorts.createdAt));
}

/** Cohorts feeding a role, for the role page. */
export async function cohortsForRole(viewer: Viewer, roleId: string) {
  if (!can(viewer, "pipeline.view")) return [];
  const rows = await db
    .select({ c: cohorts, universityName: universities.name })
    .from(cohorts)
    .innerJoin(universities, eq(universities.id, cohorts.universityId))
    .where(eq(cohorts.roleId, roleId))
    .orderBy(asc(cohorts.stage));
  const fun = await funnels("cohort", rows.map((r) => r.c.id));
  return rows.map((r) => ({ ...r.c, universityName: r.universityName, trackName: null, roleCode: null, roleTitle: null, funnel: fun.get(r.c.id) ?? emptyFunnel() }));
}
