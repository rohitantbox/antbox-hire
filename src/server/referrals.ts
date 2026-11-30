import "server-only";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { candidates, referralIntake, roles } from "@/db/schema";
import { peopleV, referralFilesV, referralsV } from "@/db/views";
import { can, type Viewer } from "@/lib/permissions";
import { audit } from "./audit";
import { normaliseEmail, normaliseMobile } from "@/lib/rules";
import { createCandidate, findDuplicates } from "./candidates";
import { HireError } from "./errors";
import { send } from "./outbox";
import { addToRole, syncReferral } from "./pipeline";
import { getSettings } from "./settings";

type Actor = Viewer & { name: string; email: string };

/** Every referral People has, with what Hire decided about it. Empty when People hasn't shared the view yet. */
export async function listReferrals(viewer: Viewer) {
  if (!can(viewer, "referrals.triage")) return [];
  let rows: (typeof referralsV.$inferSelect & { referrerName: string | null })[] = [];
  try {
    rows = await db
      .select({
        referralId: referralsV.referralId,
        referrerId: referralsV.referrerId,
        referrerEmployeeCode: referralsV.referrerEmployeeCode,
        openingRef: referralsV.openingRef,
        candidateName: referralsV.candidateName,
        candidateEmail: referralsV.candidateEmail,
        candidateMobile: referralsV.candidateMobile,
        candidateLinkedinUrl: referralsV.candidateLinkedinUrl,
        candidateCurrentRole: referralsV.candidateCurrentRole,
        howTheyKnow: referralsV.howTheyKnow,
        note: referralsV.note,
        cvFileId: referralsV.cvFileId,
        consentConfirmedAt: referralsV.consentConfirmedAt,
        status: referralsV.status,
        createdAt: referralsV.createdAt,
        referrerName: sql<string | null>`coalesce(${peopleV.preferredName}, ${peopleV.fullName})`,
      })
      .from(referralsV)
      .leftJoin(peopleV, eq(peopleV.id, referralsV.referrerId))
      .orderBy(desc(referralsV.createdAt))
      .limit(500);
  } catch (e) {
    console.error("referrals view unavailable", e);
    return [];
  }
  const ids = rows.map((r) => r.referralId);
  const decided = ids.length ? await db.select({ d: referralIntake, code: candidates.code }).from(referralIntake).leftJoin(candidates, eq(candidates.id, referralIntake.candidateId)).where(inArray(referralIntake.referralId, ids)) : [];
  const roleIds = rows.map((r) => r.openingRef).filter((x): x is string => !!x && /^[0-9a-f-]{36}$/i.test(x));
  const roleRows = roleIds.length ? await db.select({ id: roles.id, code: roles.code, title: roles.title, status: roles.status }).from(roles).where(inArray(roles.id, roleIds)) : [];
  return rows.map((r) => {
    const d = decided.find((x) => x.d.referralId === r.referralId);
    return { ...r, decision: d?.d ?? null, candidateCode: d?.code ?? null, role: roleRows.find((x) => x.id === r.openingRef) ?? null, waiting: !d && !["WITHDRAWN", "DUPLICATE"].includes(r.status) };
  });
}
export type ReferralRow = Awaited<ReturnType<typeof listReferrals>>[number];

async function loadReferral(id: string) {
  const [r] = await db.select().from(referralsV).where(eq(referralsV.referralId, id)).limit(1);
  if (!r) throw new HireError("That referral isn't in People any more.");
  const [done] = await db.select().from(referralIntake).where(eq(referralIntake.referralId, id)).limit(1);
  if (done) throw new HireError("Someone has already decided on this referral.");
  if (r.status === "WITHDRAWN") throw new HireError("The referrer withdrew it.");
  return r;
}

/**
 * Take a referral in: a candidate record (or the existing one, when it's someone we already know) and an application
 * on the role they were referred for, or the role picked here.
 */
export async function takeIn(viewer: Actor, referralId: string, roleId: string | null) {
  if (!can(viewer, "referrals.triage")) throw new HireError("Only recruiters and admins take referrals in.");
  const r = await loadReferral(referralId);
  // Claim it first, so two people taking it in at once can't both create a candidate.
  const [claim] = await db.insert(referralIntake).values({ referralId, decision: "TAKEN_IN", decidedById: viewer.id }).onConflictDoNothing().returning({ referralId: referralIntake.referralId });
  if (!claim) throw new HireError("Someone has just taken this referral in.");
  try {
    return await takeInClaimed(viewer, r, roleId);
  } catch (e) {
    await db.delete(referralIntake).where(and(eq(referralIntake.referralId, referralId), isNull(referralIntake.candidateId)));
    throw e;
  }
}

async function takeInClaimed(viewer: Actor, r: typeof referralsV.$inferSelect, roleId: string | null) {
  const referralId = r.referralId;
  const targetRole = roleId || (r.openingRef && /^[0-9a-f-]{36}$/i.test(r.openingRef) ? r.openingRef : null);
  // People's values may differ in case or format from ours; compare like with like.
  const dups = await findDuplicates(normaliseEmail(r.candidateEmail), normaliseMobile(r.candidateMobile));
  const known = dups.find((d) => d.kind === "candidate");
  const employee = dups.find((d) => d.kind === "employee" && d.status !== "EXITED");
  if (employee) throw new HireError(`${employee.name} already works at AntBox (${employee.code}). Decline it as a duplicate.`);
  if (known) {
    const [k] = await db.select({ referrerId: candidates.referrerId }).from(candidates).where(eq(candidates.id, known.id)).limit(1);
    // One referrer per person: a second one would have no status to follow and could sit on their panel.
    if (k?.referrerId && k.referrerId !== r.referrerId) throw new HireError(`${known.name} (${known.code}) was already referred by someone else. Decline this one as a duplicate.`);
  }
  const candidate = known
    ? { id: known.id }
    : await createCandidate(
        viewer,
        { fullName: r.candidateName, email: r.candidateEmail, mobile: r.candidateMobile, linkedinUrl: r.candidateLinkedinUrl, currentRole: r.candidateCurrentRole, source: "REFERRAL", notes: r.note },
        null,
        { allowDuplicate: true, referral: { id: r.referralId, referrerId: r.referrerId, peopleCvFileId: r.cvFileId, consentAt: r.consentConfirmedAt } },
      );
  if (known) await db.update(candidates).set({ referralId: sql`coalesce(${candidates.referralId}, ${r.referralId}::uuid)`, referrerId: sql`coalesce(${candidates.referrerId}, ${r.referrerId}::uuid)` }).where(eq(candidates.id, known.id));
  await db.transaction(async (tx) => {
    await tx.update(referralIntake).set({ candidateId: candidate.id }).where(eq(referralIntake.referralId, referralId));
    await audit({ actorId: viewer.id, action: "referral.take_in", entity: "referral", entityId: referralId, changes: { candidate: { from: null, to: candidate.id } } }, tx);
  });
  let app: { id: string } | null = null;
  if (targetRole) app = await addToRole(viewer, candidate.id, targetRole).catch((e) => (e instanceof HireError ? null : Promise.reject(e)));
  if (app) await syncReferral(app.id, viewer.name);
  else
    await send({
      target: "PEOPLE",
      path: `/api/internal/referrals/${referralId}/status`,
      key: `referral-status:${referralId}:RECEIVED`,
      label: `Referral for ${r.candidateName}: received`,
      by: viewer.name,
      body: { status: "RECEIVED", note: null, trail_talent_code: null },
    });
  if (!app) await db.update(referralIntake).set({ lastStatusSent: "RECEIVED" }).where(eq(referralIntake.referralId, referralId));
  return { candidateId: candidate.id, applicationId: app?.id ?? null };
}

/** Decline: not a fit right now, or someone we already have. The referrer sees only the status and a safe note. */
export async function decline(viewer: Actor, referralId: string, kind: "DECLINED" | "DUPLICATE", reason: string | null) {
  if (!can(viewer, "referrals.triage")) throw new HireError("Only recruiters and admins decide on referrals.");
  const r = await loadReferral(referralId);
  if (kind === "DECLINED" && !reason) throw new HireError("Say why (the referrer won't see this).", { reason: "Say why." });
  await db.transaction(async (tx) => {
    const [won] = await tx.insert(referralIntake).values({ referralId, decision: kind, reason, decidedById: viewer.id, lastStatusSent: kind === "DUPLICATE" ? "DUPLICATE" : "NOT_PROCEEDING" }).onConflictDoNothing().returning({ id: referralIntake.referralId });
    if (!won) throw new HireError("Someone has just decided on this referral.");
    await audit({ actorId: viewer.id, action: `referral.${kind.toLowerCase()}`, entity: "referral", entityId: referralId, changes: { decision: { from: null, to: kind } } }, tx);
  });
  const status = kind === "DUPLICATE" ? "DUPLICATE" : "NOT_PROCEEDING";
  await send({
    target: "PEOPLE",
    path: `/api/internal/referrals/${referralId}/status`,
    key: `referral-status:${referralId}:${status}`,
    label: `Referral for ${r.candidateName}: ${kind === "DUPLICATE" ? "already referred" : "not proceeding"}`,
    by: viewer.name,
    body: { status, note: kind === "DUPLICATE" ? "We already have this person." : "Thanks for the referral. We're not taking it forward right now.", trail_talent_code: null },
  });
}

/** A referral's CV, read from People's CV-only view. */
export async function referralCv(fileId: string) {
  const res: unknown = await db.execute(sql`select ${referralFilesV.name} as name, ${referralFilesV.mime} as mime, encode(data, 'base64') as b64 from ${referralFilesV} where ${referralFilesV.id} = ${fileId} limit 1`);
  // postgres-js returns the rows; PGlite (local preview) wraps them.
  const rows = (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as { name: string; mime: string; b64: string }[];
  return rows[0] ?? null;
}

/** Referrals no one has decided on for longer than the setting. */
export async function waitingTooLong(viewer: Viewer) {
  const s = await getSettings();
  const cutoff = Date.now() - s.referral_waiting_days * 86_400_000;
  return (await listReferrals(viewer)).filter((r) => r.waiting && r.createdAt.getTime() < cutoff);
}
