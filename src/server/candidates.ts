import "server-only";
import { and, desc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, feedback, interviews, offers, outbox, roles, settings, stageEvents, universities } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";
import { isEmail, normaliseEmail, normaliseMobile, normaliseUrl, phoneKey } from "@/lib/rules";
import { mergeSettings } from "@/lib/settings";
import { CANDIDATE_SOURCES, is, type ApplicationStage, type CandidateSource } from "@/lib/values";
import { audit } from "./audit";
import { nextCode } from "./codes";
import { HireError } from "./errors";
import { cvContentProblem, cvProblem, deleteCv, storeCv } from "./files";
import { employeesMatching } from "./people";
import { candidateScope, visibleRoleIds } from "./scope";

export type CandidateRow = typeof candidates.$inferSelect;

/** Personal fields: logged as "changed", never with their values, and blanked on erase. */
const PERSONAL = ["fullName", "email", "mobile", "city", "linkedinUrl", "githubUrl", "portfolioUrl", "currentRole", "notes"] as const;

const txt = (v: unknown, max = 200) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};

export function readCandidate(raw: Record<string, unknown>) {
  const errors: Record<string, string> = {};
  const fullName = txt(raw.fullName, 120);
  if (!fullName) errors.fullName = "Their name, please.";
  const emailRaw = txt(raw.email, 200);
  const email = normaliseEmail(emailRaw);
  if (email && !isEmail(email)) errors.email = "That doesn't look like an email.";
  const mobileRaw = txt(raw.mobile, 40);
  const mobile = normaliseMobile(mobileRaw);
  if (mobileRaw && !mobile) errors.mobile = "A 10-digit Indian number, or one starting with +.";
  if (!email && !mobileRaw) errors.email = "An email or a mobile, so we can reach them.";
  const urls: Record<string, string | null> = {};
  for (const k of ["linkedinUrl", "githubUrl", "portfolioUrl"]) {
    const v = txt(raw[k], 300);
    urls[k] = normaliseUrl(v);
    if (v && !urls[k]) errors[k] = "That isn't a web link.";
  }
  const source = String(raw.source ?? "") as CandidateSource;
  if (!is.source(source)) errors.source = "Where did they come from?";
  const gy = txt(raw.gradYear, 4);
  const gradYear = gy ? Number(gy) : null;
  if (gy && (!Number.isInteger(gradYear) || gradYear! < 1980 || gradYear! > 2040)) errors.gradYear = "A year like 2027.";
  const consent = raw.consent === "on" || raw.consent === true;
  if (Object.keys(errors).length) throw new HireError("Check the highlighted fields.", errors);
  return {
    fullName: fullName!,
    email,
    mobile,
    city: txt(raw.city, 80),
    linkedinUrl: urls.linkedinUrl,
    githubUrl: urls.githubUrl,
    portfolioUrl: urls.portfolioUrl,
    universityId: txt(raw.universityId) ?? null,
    collegeName: txt(raw.collegeName, 160),
    degree: txt(raw.degree, 60),
    branch: txt(raw.branch, 80),
    gradYear,
    currentRole: txt(raw.currentRole, 120),
    source,
    sourceDetail: txt(raw.sourceDetail, 160),
    cohortId: txt(raw.cohortId) ?? null,
    ownerId: txt(raw.ownerId) ?? null,
    tags: String(raw.tags ?? "")
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 10),
    notes: txt(raw.notes, 4000),
    consent,
    consentHow: txt(raw.consentHow, 120),
  };
}

export type Duplicate = { kind: "candidate"; id: string; code: string; name: string } | { kind: "employee"; id: string; code: string; name: string; status: string; rehireEligible: boolean | null };

/** Same email or mobile: other candidates (any time) and People employees. */
export async function findDuplicates(email: string | null, mobile: string | null, exceptId?: string): Promise<Duplicate[]> {
  const conds: SQL[] = [];
  if (email) conds.push(eq(candidates.email, email));
  const key = phoneKey(mobile);
  if (key) conds.push(eq(sql`right(regexp_replace(coalesce(${candidates.mobile}, ''), '[^0-9]', '', 'g'), 10)`, key));
  const out: Duplicate[] = [];
  if (conds.length) {
    const rows = await db
      .select({ id: candidates.id, code: candidates.code, name: candidates.fullName })
      .from(candidates)
      .where(and(or(...conds), isNull(candidates.erasedAt), exceptId ? ne(candidates.id, exceptId) : undefined))
      .limit(5);
    out.push(...rows.map((r) => ({ kind: "candidate" as const, ...r })));
  }
  const emps = await employeesMatching(email, mobile).catch(() => []);
  out.push(...emps.map((e) => ({ kind: "employee" as const, id: e.id, code: e.employeeCode, name: e.name, status: e.status, rehireEligible: e.rehireEligible })));
  return out;
}

export async function createCandidate(viewer: Viewer, raw: Record<string, unknown>, cv: File | null, opts: { allowDuplicate?: boolean; referral?: { id: string; referrerId: string; peopleCvFileId: string | null; consentAt: Date | null } } = {}) {
  if (!can(viewer, "candidates.edit")) throw new HireError("You can't add candidates.");
  const v = readCandidate(raw);
  if (!v.consent && !opts.referral) throw new HireError("Check the highlighted fields.", { consent: "Confirm they agreed to be considered and contacted." });
  const problem = cvProblem(cv) ?? (await cvContentProblem(cv));
  if (problem) throw new HireError(problem, { cv: problem });
  const dups = await findDuplicates(v.email, v.mobile);
  // A current employee can be considered for another role only as an internal move.
  const blocking = dups.filter((d) => d.kind === "candidate" || (d.kind === "employee" && d.status !== "EXITED" && v.source !== "INTERNAL"));
  if (blocking.length && !opts.allowDuplicate) {
    const d = blocking[0];
    throw new HireError(
      d.kind === "candidate" ? `${d.name} (${d.code}) already has that email or mobile. Open their record instead.` : `${d.name} (${d.code}) already works at AntBox. To consider them for this role, pick "Internal move" as the source.`,
      { email: "Already in Hire or People." },
    );
  }
  const exitedNoRehire = dups.find((d) => d.kind === "employee" && d.status === "EXITED" && d.rehireEligible === false);
  const { consent, consentHow, ...fields } = v;
  return db.transaction(async (tx) => {
    const code = await nextCode("C", 4, tx);
    const [row] = await tx
      .insert(candidates)
      .values({
        ...fields,
        code,
        source: opts.referral ? "REFERRAL" : fields.source,
        referralId: opts.referral?.id ?? null,
        referrerId: opts.referral?.referrerId ?? null,
        peopleCvFileId: opts.referral?.peopleCvFileId ?? null,
        // Consent is what was actually recorded: never assumed.
        consentAt: opts.referral ? opts.referral.consentAt : consent ? new Date() : null,
        consentHow: opts.referral ? (opts.referral.consentAt ? "Referrer confirmed in AntBox People" : "Not recorded in People: confirm with them first") : consentHow,
        employeeId: dups.find((d) => d.kind === "employee")?.id ?? null,
        notes: exitedNoRehire ? [fields.notes, `People marks ${exitedNoRehire.code} as not eligible for rehire.`].filter(Boolean).join("\n\n") : fields.notes,
        createdById: viewer.id,
      })
      .returning();
    if (cv && cv.size) {
      const f = await storeCv(code, cv);
      await tx.update(candidates).set({ cvKey: f.key, cvName: f.name, cvMime: f.mime, cvSize: f.size }).where(eq(candidates.id, row.id));
    }
    // Until they're on a role, the retention clock runs from today.
    await refreshRetention(row.id, tx);
    await audit({ actorId: viewer.id, action: "candidate.create", entity: "candidate", entityId: row.id, changes: { code: { from: null, to: code }, source: { from: null, to: row.source } } }, tx);
    return row;
  });
}

export async function updateCandidate(viewer: Viewer, id: string, raw: Record<string, unknown>, cv: File | null) {
  if (!can(viewer, "candidates.edit")) throw new HireError("You can't change candidates.");
  if (!(await getCandidate(viewer, id))) throw new HireError("That candidate no longer exists.");
  const [before] = await db.select().from(candidates).where(eq(candidates.id, id)).limit(1);
  if (!before || before.erasedAt) throw new HireError("That candidate no longer exists.");
  const v = readCandidate({ ...raw, source: raw.source ?? before.source });
  const problem = cvProblem(cv) ?? (await cvContentProblem(cv));
  if (problem) throw new HireError(problem, { cv: problem });
  const dups = (await findDuplicates(v.email, v.mobile, id)).filter((d) => d.kind === "candidate");
  if (dups.length) throw new HireError(`${dups[0].name} (${dups[0].code}) already has that email or mobile.`, { email: "Used by another candidate." });
  const { consent, consentHow, ...fields } = v;
  void consent;
  await db.transaction(async (tx) => {
    const set: Partial<CandidateRow> = { ...fields, consentHow: consentHow ?? before.consentHow };
    if (cv && cv.size) {
      const f = await storeCv(before.code, cv);
      Object.assign(set, { cvKey: f.key, cvName: f.name, cvMime: f.mime, cvSize: f.size });
    }
    await tx.update(candidates).set(set).where(eq(candidates.id, id));
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const [k, to] of Object.entries(set)) {
      const from = before[k as keyof CandidateRow];
      if (JSON.stringify(from ?? null) === JSON.stringify(to ?? null)) continue;
      changes[k] = (PERSONAL as readonly string[]).includes(k) || k.startsWith("cv") ? { from: "…", to: "changed" } : { from, to };
    }
    await audit({ actorId: viewer.id, action: "candidate.update", entity: "candidate", entityId: id, changes }, tx);
  });
  if (cv && cv.size && before.cvKey) await deleteCv(before.cvKey);
}

/**
 * Erase (DPDP): blank every personal field and delete the CV. Keeps the code, source, university and the
 * applications' stages, so the numbers still add up. Not for hired people (People holds their record).
 */
export async function eraseCandidate(viewer: Viewer, id: string, reason: string) {
  if (!can(viewer, "candidates.edit")) throw new HireError("You can't erase candidates.");
  if (!(await getCandidate(viewer, id))) throw new HireError("That candidate no longer exists.");
  const [c] = await db.select().from(candidates).where(eq(candidates.id, id)).limit(1);
  if (!c || c.erasedAt) throw new HireError("Already erased.");
  const [hired] = await db.select({ id: applications.id }).from(applications).where(and(eq(applications.candidateId, id), eq(applications.stage, "HIRED"))).limit(1);
  if (hired) throw new HireError("They were hired, so AntBox People holds their record. Erase it there.");
  const [open] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.candidateId, id), sql`${applications.stage} not in ('REJECTED', 'WITHDRAWN', 'HIRED')`))
    .limit(1);
  if (open) throw new HireError("Close their open applications first.");
  await db.transaction(async (tx) => {
    await tx
      .update(candidates)
      .set({
        fullName: `Erased candidate ${c.code}`,
        email: null,
        mobile: null,
        city: null,
        linkedinUrl: null,
        githubUrl: null,
        portfolioUrl: null,
        currentRole: null,
        notes: null,
        tags: [],
        cvKey: null,
        cvName: null,
        cvMime: null,
        cvSize: null,
        peopleCvFileId: null,
        erasedAt: new Date(),
      })
      .where(eq(candidates.id, id));
    await tx.update(applications).set({ rejectNote: null, overrideReason: null }).where(eq(applications.candidateId, id));
    // Everything written about them goes too; scores, stages and dates stay for the numbers.
    const appIds = tx.select({ id: applications.id }).from(applications).where(eq(applications.candidateId, id));
    const ivIds = tx.select({ id: interviews.id }).from(interviews).where(inArray(interviews.applicationId, appIds));
    await tx.update(feedback).set({ strengths: null, concerns: null, notes: null }).where(inArray(feedback.interviewId, ivIds));
    await tx.update(interviews).set({ submissionUrl: null }).where(inArray(interviews.applicationId, appIds));
    await tx.update(stageEvents).set({ note: null }).where(inArray(stageEvents.applicationId, appIds));
    await tx.update(offers).set({ notes: null, letterUrl: null, declineReason: null }).where(inArray(offers.applicationId, appIds));
    // Their name in calls to other apps (labels and bodies) is replaced by their code.
    await tx
      .update(outbox)
      .set({ label: sql`replace(${outbox.label}, ${c.fullName}, ${c.code})`, body: sql`replace(${outbox.body}::text, ${c.fullName}, ${c.code})::jsonb` })
      .where(sql`${outbox.label} like ${"%" + c.fullName + "%"} or ${outbox.body}::text like ${"%" + c.fullName + "%"}`);
    await audit({ actorId: viewer.id, action: "candidate.erase", entity: "candidate", entityId: id, changes: { erased: { from: null, to: reason.slice(0, 200) || "Asked to be forgotten" } } }, tx);
  });
  await deleteCv(c.cvKey);
}

export type CandidateListRow = {
  c: CandidateRow;
  universityName: string | null;
  apps: { id: string; code: string; roleId: string; roleCode: string; roleTitle: string; stage: ApplicationStage; stageChangedAt: Date }[];
};

/** Candidates someone can see: everyone for recruiters and campus, only those on their roles for hiring managers. */
export async function listCandidates(
  viewer: Viewer,
  f: { q?: string; source?: string; universityId?: string; stage?: string; roleId?: string; tag?: string; erased?: boolean; limit?: number } = {},
): Promise<CandidateListRow[]> {
  const ids = await visibleRoleIds(viewer);
  const scope = await candidateScope(viewer);
  if (ids && !ids.length && !viewer.permissions.has("hire.campus")) return [];
  const where: SQL[] = [];
  if (scope) where.push(scope);
  if (!f.erased) where.push(isNull(candidates.erasedAt));
  if (f.q) {
    const q = `%${f.q.trim().replace(/[%_]/g, "")}%`;
    const digits = f.q.replace(/\D/g, "");
    where.push(or(ilike(candidates.fullName, q), ilike(candidates.email, q), ilike(candidates.code, q), ilike(candidates.collegeName, q), digits.length >= 4 ? ilike(candidates.mobile, `%${digits}%`) : undefined)!);
  }
  if (f.source && is.source(f.source)) where.push(eq(candidates.source, f.source));
  if (f.universityId) where.push(eq(candidates.universityId, f.universityId));
  if (f.tag) where.push(sql`${f.tag} = any(${candidates.tags})`);
  const appWhere: SQL[] = [];
  if (f.roleId) appWhere.push(eq(applications.roleId, f.roleId));
  if (f.stage && is.stage(f.stage)) appWhere.push(eq(applications.stage, f.stage));
  if (appWhere.length) {
    where.push(
      inArray(
        candidates.id,
        db
          .select({ id: applications.candidateId })
          .from(applications)
          .where(and(...appWhere)),
      ),
    );
  }
  const rows = await db
    .select({ c: candidates, universityName: universities.name })
    .from(candidates)
    .leftJoin(universities, eq(universities.id, candidates.universityId))
    .where(and(...where))
    .orderBy(desc(candidates.updatedAt))
    .limit(f.limit ?? 300);
  if (!rows.length) return [];
  const apps = await db
    .select({ id: applications.id, code: applications.code, candidateId: applications.candidateId, roleId: applications.roleId, roleCode: roles.code, roleTitle: roles.title, stage: applications.stage, stageChangedAt: applications.stageChangedAt })
    .from(applications)
    .innerJoin(roles, eq(roles.id, applications.roleId))
    .where(and(inArray(applications.candidateId, rows.map((r) => r.c.id)), ids ? (ids.length ? inArray(applications.roleId, ids) : sql`false`) : undefined))
    .orderBy(desc(applications.stageChangedAt));
  return rows.map((r) => ({ ...r, apps: apps.filter((a) => a.candidateId === r.c.id) }));
}

export async function getCandidate(viewer: Viewer, id: string) {
  const [row] = await db.select({ c: candidates, universityName: universities.name }).from(candidates).leftJoin(universities, eq(universities.id, candidates.universityId)).where(eq(candidates.id, id)).limit(1);
  if (!row) return null;
  const scope = await candidateScope(viewer);
  if (scope) {
    const [mine] = await db.select({ id: candidates.id }).from(candidates).where(and(eq(candidates.id, id), scope)).limit(1);
    if (!mine) return null;
  }
  return row;
}

/** Candidates whose retention date has passed and who were never hired: offered for erasure on Today and in Settings. */
export async function dueForErasure(viewer: Viewer) {
  const today = new Date().toISOString().slice(0, 10);
  const scope = await candidateScope(viewer);
  return db
    .select({ id: candidates.id, code: candidates.code, name: candidates.fullName, retainUntil: candidates.retainUntil })
    .from(candidates)
    .where(and(scope ?? undefined, isNull(candidates.erasedAt), sql`${candidates.retainUntil} <= ${today}`, sql`not exists (select 1 from hire.applications a where a.candidate_id = ${candidates.id} and a.stage not in ('REJECTED','WITHDRAWN'))`))
    .orderBy(candidates.retainUntil)
    .limit(200);
}

/** Recomputes a candidate's retention date after their applications change. Hired or open → no date. */
export async function refreshRetention(candidateId: string, tx: Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db = db) {
  // Read settings through the same transaction: a second connection here can deadlock a single-connection pool.
  const s = mergeSettings(await tx.select({ key: settings.key, value: settings.value }).from(settings));
  const apps = await tx.select({ stage: applications.stage, at: applications.stageChangedAt }).from(applications).where(eq(applications.candidateId, candidateId));
  const live = apps.some((a) => !["REJECTED", "WITHDRAWN"].includes(a.stage));
  if (live) {
    await tx.update(candidates).set({ retainUntil: null }).where(eq(candidates.id, candidateId));
    return;
  }
  if (!apps.length) {
    // Never put on a role: kept for the retention period from when they were added, not forever.
    const [c] = await tx.select({ createdAt: candidates.createdAt }).from(candidates).where(eq(candidates.id, candidateId)).limit(1);
    const from = c?.createdAt ?? new Date();
    await tx.update(candidates).set({ retainUntil: new Date(from.getTime() + s.retention_days * 86_400_000).toISOString().slice(0, 10) }).where(eq(candidates.id, candidateId));
    return;
  }
  const last = apps.reduce((m, a) => (a.at > m ? a.at : m), apps[0].at);
  const until = new Date(last.getTime() + s.retention_days * 86_400_000).toISOString().slice(0, 10);
  await tx.update(candidates).set({ retainUntil: until }).where(eq(candidates.id, candidateId));
}

export { CANDIDATE_SOURCES };
