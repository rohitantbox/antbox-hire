import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, feedback, interviewPanel, interviews, offers, referralIntake, roles, stageEvents } from "@/db/schema";
import { peopleV } from "@/db/views";
import { can, type Viewer } from "@/lib/permissions";
import { approvalReasons, canMove, furthest, missingFeedback, normaliseUrl, unheld } from "@/lib/rules";
import { scorecardFor } from "@/lib/settings";
import { is, isOpenStage, referralStatusFor, STAGES, type ApplicationStage, type InterviewKind, type Overall } from "@/lib/values";
import { audit } from "./audit";
import { getCandidate, refreshRetention } from "./candidates";
import { nextCode } from "./codes";
import { HireError } from "./errors";
import { send } from "./outbox";
import { canSeeRole } from "./scope";
import { getSettings } from "./settings";
import { budgetLines } from "./roles";
import { listActivePeople, namesOf } from "./people";
import { hireOrigin } from "./links";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Actor = Viewer & { name: string; email: string };

const txt = (v: unknown, max = 500) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
/** A web link someone typed, or null. Anything that isn't http(s) is refused. */
function link(v: unknown, field: string) {
  const raw = txt(v, 300);
  if (!raw) return null;
  const url = normaliseUrl(raw);
  if (!url) throw new HireError("That isn't a web link.", { [field]: "A web link, like meet.google.com/…" });
  return url;
}

// ── Applications ────────────────────────────────────────────────────────

async function loadApp(id: string) {
  const [row] = await db
    .select({ a: applications, c: candidates, r: roles })
    .from(applications)
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .innerJoin(roles, eq(roles.id, applications.roleId))
    .where(eq(applications.id, id))
    .limit(1);
  return row ?? null;
}

async function requireEditable(viewer: Viewer, appId: string) {
  if (!can(viewer, "pipeline.edit")) throw new HireError("You can't change the pipeline.");
  const row = await loadApp(appId);
  if (!row || !(await canSeeRole(viewer, row.r.id))) throw new HireError("That application no longer exists.");
  if (row.c.erasedAt) throw new HireError("This candidate was erased.");
  return row;
}

/** Put a candidate on a role. One open application per person per role. */
export async function addToRole(viewer: Actor, candidateId: string, roleId: string, opts: { cohortId?: string | null; stage?: ApplicationStage; tx?: Tx } = {}) {
  if (!can(viewer, "pipeline.edit")) throw new HireError("You can't change the pipeline.");
  if (!(await canSeeRole(viewer, roleId))) throw new HireError("That role isn't one of yours.");
  if (!(await getCandidate(viewer, candidateId))) throw new HireError("That candidate isn't one you can see.");
  const run = async (tx: Tx) => {
    const [role] = await tx.select().from(roles).where(eq(roles.id, roleId)).limit(1);
    if (!role) throw new HireError("That role no longer exists.");
    if (role.status === "CLOSED" || role.status === "FILLED") throw new HireError(`${role.code} is ${role.status === "FILLED" ? "filled" : "closed"}. Reopen it first.`);
    const [open] = await tx
      .select({ code: applications.code })
      .from(applications)
      .where(and(eq(applications.candidateId, candidateId), eq(applications.roleId, roleId), sql`${applications.stage} not in ('REJECTED','WITHDRAWN')`))
      .limit(1);
    if (open) throw new HireError(`They're already on ${role.code} (${open.code}).`);
    const code = await nextCode("A", 4, tx);
    const stage = opts.stage ?? "APPLIED";
    // Someone who came through a campus cohort counts against it on this role too.
    const [cand] = await tx.select({ cohortId: candidates.cohortId }).from(candidates).where(eq(candidates.id, candidateId)).limit(1);
    const [app] = await tx
      .insert(applications)
      .values({ code, candidateId, roleId, cohortId: opts.cohortId ?? cand?.cohortId ?? null, stage, furthestStage: stage, ownerId: role.recruiterId ?? viewer.id, createdById: viewer.id })
      .returning();
    await tx.insert(stageEvents).values({ applicationId: app.id, fromStage: null, toStage: stage, byId: viewer.id });
    await tx.update(candidates).set({ retainUntil: null, updatedAt: new Date() }).where(eq(candidates.id, candidateId));
    await audit({ actorId: viewer.id, action: "application.create", entity: "application", entityId: app.id, changes: { role: { from: null, to: role.code }, stage: { from: null, to: stage } } }, tx);
    return app;
  };
  const app = opts.tx ? await run(opts.tx) : await db.transaction(run);
  if (!opts.tx) await syncReferral(app.id, viewer.name);
  return app;
}

/** Everything an application needs before a decision (offer or rejection after interviews). */
export async function decisionBlockers(appId: string) {
  const ivs = await db.select().from(interviews).where(eq(interviews.applicationId, appId));
  if (!ivs.length) return { missing: [], unheld: 0 };
  const panel = await db.select().from(interviewPanel).where(inArray(interviewPanel.interviewId, ivs.map((i) => i.id)));
  const fb = await db.select({ interviewId: feedback.interviewId, authorId: feedback.authorId }).from(feedback).where(inArray(feedback.interviewId, ivs.map((i) => i.id)));
  const names = await namesOf(panel.map((p) => p.interviewerId));
  const missing = missingFeedback(
    ivs.map((i) => ({
      id: i.id,
      name: i.name,
      status: i.status,
      panel: panel.filter((p) => p.interviewId === i.id).map((p) => p.interviewerId),
      submitted: fb.filter((f) => f.interviewId === i.id).map((f) => f.authorId),
    })),
  ).map((m) => ({ ...m, missing: m.missing.map((id) => names.get(id) ?? "Someone") }));
  return { missing, unheld: unheld(ivs) };
}

function blockerText(b: Awaited<ReturnType<typeof decisionBlockers>>) {
  const parts: string[] = [];
  if (b.missing.length) parts.push(`feedback is still owed by ${b.missing.map((m) => `${m.missing.join(", ")} (${m.name})`).join("; ")}`);
  if (b.unheld) parts.push(`${b.unheld} interview${b.unheld === 1 ? " is" : "s are"} past their time but not marked done`);
  return parts.join(", and ");
}

/**
 * Move an application. Forward any number of steps, back one, or end it. Offer and rejection wait for the panel's
 * feedback; an admin can override with a reason, which is logged.
 */
export async function moveApplication(viewer: Actor, appId: string, input: { to: unknown; note?: unknown; rejectReason?: unknown; withdrawnBy?: unknown; override?: unknown }) {
  const row = await requireEditable(viewer, appId);
  const to = String(input.to ?? "") as ApplicationStage;
  if (!is.stage(to)) throw new HireError("Pick a stage.");
  const from = row.a.stage;
  if (!canMove(from, to)) throw new HireError(to === "HIRED" ? "Someone is hired by accepting their offer." : `Can't move from ${STAGES[from]} to ${STAGES[to]}.`);
  const note = txt(input.note);
  const override = txt(input.override, 300);
  if (to === "REJECTED" && !is.rejectReason(input.rejectReason)) throw new HireError("Pick why they're not proceeding.", { rejectReason: "Pick a reason." });
  if (to === "WITHDRAWN" && input.withdrawnBy !== "US" && input.withdrawnBy !== "THEM") throw new HireError("Who pulled out?");
  if ((to === "OFFER" || to === "REJECTED") && row.c.referrerId === viewer.id) throw new HireError("You referred this candidate, so someone else on the hiring team makes this call.");
  if (to === "OFFER" || to === "REJECTED") {
    const b = await decisionBlockers(appId);
    if (b.missing.length || b.unheld) {
      if (!override) throw new HireError(`Wait: ${blockerText(b)}.`, { override: can(viewer, "rules.override") ? "Or give a reason to go ahead anyway." : "" });
      if (!can(viewer, "rules.override")) throw new HireError(`Only a Hire admin can decide before the feedback is in (${blockerText(b)}).`);
    }
  }
  await db.transaction(async (tx) => {
    await tx
      .update(applications)
      .set({
        stage: to,
        stageChangedAt: new Date(),
        furthestStage: isOpenStage(to) ? furthest(row.a.furthestStage, to) : row.a.furthestStage,
        rejectReason: to === "REJECTED" ? String(input.rejectReason) : isOpenStage(to) ? null : row.a.rejectReason,
        rejectNote: to === "REJECTED" ? note : isOpenStage(to) ? null : row.a.rejectNote,
        withdrawnBy: to === "WITHDRAWN" ? (input.withdrawnBy as "US" | "THEM") : null,
        overrideReason: override ?? row.a.overrideReason,
      })
      .where(eq(applications.id, appId));
    await tx.insert(stageEvents).values({ applicationId: appId, fromStage: from, toStage: to, note: [note, override ? `Override: ${override}` : null].filter(Boolean).join(" · ") || null, byId: viewer.id });
    // Ending an application, or taking it back out of Offer, withdraws any live offer on it.
    if (!isOpenStage(to) || (from === "OFFER" && to !== "HIRED")) await tx.update(offers).set({ status: "WITHDRAWN" }).where(and(eq(offers.applicationId, appId), inArray(offers.status, ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT"])));
    await refreshRetention(row.c.id, tx);
    await audit({ actorId: viewer.id, action: "application.move", entity: "application", entityId: appId, changes: { stage: { from, to }, ...(override ? { override: { from: null, to: override } } : {}) } }, tx);
  });
  await syncReferral(appId, viewer.name);
}

async function moveCount(candidateId: string) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(stageEvents)
    .innerJoin(applications, eq(applications.id, stageEvents.applicationId))
    .where(eq(applications.candidateId, candidateId));
  return n;
}

/** Tell People where a referred candidate has got to: the status only, never interview detail. */
export async function syncReferral(appId: string, by: string | null) {
  const row = await loadApp(appId);
  if (!row?.c.referralId) return;
  // The referrer sees the furthest any of the candidate's applications has got, so a second role doesn't undo the first.
  const all = await db.select({ stage: applications.stage }).from(applications).where(eq(applications.candidateId, row.c.id));
  const order: ApplicationStage[] = ["WITHDRAWN", "REJECTED", "APPLIED", "SCREENING", "ASSIGNMENT", "INTERVIEW", "OFFER", "HIRED"];
  const best = all.map((a) => a.stage).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0] ?? row.a.stage;
  const status = referralStatusFor(best);
  if (status === "HIRED") return; // sent by the hand-over once People has the employee
  // Only real changes reach the referrer (People notifies them on each one).
  const [intake] = await db.select({ last: referralIntake.lastStatusSent }).from(referralIntake).where(eq(referralIntake.referralId, row.c.referralId)).limit(1);
  if (intake?.last === status) return;
  await db.update(referralIntake).set({ lastStatusSent: status }).where(eq(referralIntake.referralId, row.c.referralId));
  await send({
    target: "PEOPLE",
    path: `/api/internal/referrals/${row.c.referralId}/status`,
    body: { status, note: null, trail_talent_code: row.c.code },
    // Keyed on how many moves there have been, so a status that comes back (e.g. after a reopen) is sent again.
    key: `referral-status:${row.c.referralId}:${status}:${await moveCount(row.c.id)}`,
    label: `Referral for ${row.c.fullName}: ${status.replace("_", " ").toLowerCase()}`,
    by,
  });
}

// ── Interviews ──────────────────────────────────────────────────────────

export async function scheduleInterview(viewer: Actor, appId: string, raw: Record<string, unknown>, panelIds: string[]) {
  const row = await requireEditable(viewer, appId);
  if (!isOpenStage(row.a.stage)) throw new HireError("This application has ended.");
  const errors: Record<string, string> = {};
  const kind = String(raw.kind ?? "") as InterviewKind;
  if (!is.interviewKind(kind)) errors.kind = "Pick the kind of round.";
  const name = txt(raw.name, 60) ?? (is.interviewKind(kind) ? row.r.rounds.find((r) => r.kind === kind)?.name : null);
  if (!name) errors.name = "Name the round.";
  const when = txt(raw.scheduledAt, 40);
  const scheduledAt = when ? new Date(`${when}:00+05:30`) : null;
  if (when && Number.isNaN(scheduledAt?.getTime())) errors.scheduledAt = "Pick a date and time.";
  if (kind !== "ASSIGNMENT" && !scheduledAt) errors.scheduledAt = "When is it?";
  const dueOn = txt(raw.dueOn, 10);
  if (dueOn && !/^\d{4}-\d{2}-\d{2}$/.test(dueOn)) errors.dueOn = "Pick a date.";
  if (kind === "ASSIGNMENT" && !dueOn) errors.dueOn = "When is it due?";
  const panel = [...new Set(panelIds.filter(Boolean))];
  if (!panel.length) errors.panel = kind === "ASSIGNMENT" ? "Who reviews it?" : "Who's on the panel?";
  if (panel.length) {
    const active = new Set((await listActivePeople()).map((p) => p.id));
    if (panel.some((p) => !active.has(p))) errors.panel = "Everyone on the panel must be at AntBox now.";
  }
  // Conflict of interest: whoever referred them can't judge them.
  if (row.c.referrerId && panel.includes(row.c.referrerId)) errors.panel = "Their referrer can't sit on their panel.";
  if (Object.keys(errors).length) throw new HireError("Check the highlighted fields.", errors);
  const duration = Number(raw.durationMins) || 45;
  const iv = await db.transaction(async (tx) => {
    const code = await nextCode("IV", 4, tx);
    const [iv] = await tx
      .insert(interviews)
      .values({
        code,
        applicationId: appId,
        kind,
        name: name!,
        scheduledAt,
        durationMins: Math.min(240, Math.max(10, duration)),
        meetingUrl: link(raw.meetingUrl, "meetingUrl"),
        briefUrl: link(raw.briefUrl, "briefUrl"),
        dueOn: dueOn,
        createdById: viewer.id,
      })
      .returning();
    await tx.insert(interviewPanel).values(panel.map((p) => ({ interviewId: iv.id, interviewerId: p })));
    // Scheduling a round moves an early application along.
    const target: ApplicationStage = kind === "SCREEN" ? "SCREENING" : kind === "ASSIGNMENT" ? "ASSIGNMENT" : "INTERVIEW";
    const ix = ["APPLIED", "SCREENING", "ASSIGNMENT", "INTERVIEW"];
    if (ix.indexOf(row.a.stage) >= 0 && ix.indexOf(target) > ix.indexOf(row.a.stage)) {
      await tx.update(applications).set({ stage: target, stageChangedAt: new Date(), furthestStage: furthest(row.a.furthestStage, target) }).where(eq(applications.id, appId));
      await tx.insert(stageEvents).values({ applicationId: appId, fromStage: row.a.stage, toStage: target, note: `${name} scheduled`, byId: viewer.id });
    }
    await audit({ actorId: viewer.id, action: "interview.create", entity: "interview", entityId: iv.id, changes: { round: { from: null, to: name }, panel: { from: null, to: panel.length } } }, tx);
    return iv;
  });
  await syncReferral(appId, viewer.name);
  return iv;
}

async function loadInterview(id: string) {
  const [row] = await db
    .select({ i: interviews, a: applications, c: candidates, r: roles })
    .from(interviews)
    .innerJoin(applications, eq(applications.id, interviews.applicationId))
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .innerJoin(roles, eq(roles.id, applications.roleId))
    .where(eq(interviews.id, id))
    .limit(1);
  return row ?? null;
}

export async function updateInterview(viewer: Actor, id: string, raw: Record<string, unknown>) {
  const row = await loadInterview(id);
  if (!row) throw new HireError("That interview no longer exists.");
  const onPanel = (await db.select({ id: interviewPanel.id }).from(interviewPanel).where(and(eq(interviewPanel.interviewId, id), eq(interviewPanel.interviewerId, viewer.id))).limit(1)).length > 0;
  const editor = can(viewer, "pipeline.edit") && (await canSeeRole(viewer, row.r.id));
  if (!editor && !onPanel) throw new HireError("You're not on this interview.");
  const set: Partial<typeof interviews.$inferInsert> = {};
  if (raw.status !== undefined) {
    if (!is.interviewStatus(raw.status)) throw new HireError("Pick a status.");
    // A panel member can say a scheduled round happened or they didn't show; anything else is the hiring team's call.
    if (!editor && !(row.i.status === "SCHEDULED" && ["DONE", "NO_SHOW"].includes(raw.status))) throw new HireError("Only the hiring team can cancel or reopen a round.");
    if (!isOpenStage(row.a.stage)) throw new HireError("This application has ended.");
    // A round that happened stays happened: changing it would wipe the feedback it's owed (and the decision rule).
    if (row.i.status === "DONE" && raw.status !== "DONE") {
      const [given] = await db.select({ id: feedback.id }).from(feedback).where(eq(feedback.interviewId, id)).limit(1);
      if (given) throw new HireError("Scorecards are in for this round, so it stays held.");
      if (!can(viewer, "rules.override")) throw new HireError("Only a Hire admin can undo a round that was held.");
    }
    set.status = raw.status;
  }
  if (raw.submissionUrl !== undefined) {
    set.submissionUrl = link(raw.submissionUrl, "submissionUrl");
    set.submittedAt = set.submissionUrl ? new Date() : null;
    if (set.submissionUrl && row.i.kind === "ASSIGNMENT" && !set.status) set.status = "DONE";
  }
  if (editor && raw.scheduledAt !== undefined) {
    if (row.i.status !== "SCHEDULED") throw new HireError("Only a scheduled round can be moved.");
    const when = txt(raw.scheduledAt, 40);
    set.scheduledAt = when ? new Date(`${when}:00+05:30`) : null;
    if (set.scheduledAt && Number.isNaN(set.scheduledAt.getTime())) throw new HireError("Pick a date and time.");
  }
  if (editor && raw.meetingUrl !== undefined) set.meetingUrl = link(raw.meetingUrl, "meetingUrl");
  if (!Object.keys(set).length) return;
  await db.transaction(async (tx) => {
    await tx.update(interviews).set(set).where(eq(interviews.id, id));
    await audit({ actorId: viewer.id, action: "interview.update", entity: "interview", entityId: id, changes: Object.fromEntries(Object.entries(set).map(([k, v]) => [k, { from: (row.i as Record<string, unknown>)[k] ?? null, to: v }])) }, tx);
  });
}

/** Add or remove a panel member (not the referrer; not someone who already gave feedback). */
export async function setPanel(viewer: Actor, interviewId: string, panelIds: string[]) {
  const row = await loadInterview(interviewId);
  if (!row) throw new HireError("That interview no longer exists.");
  if (!can(viewer, "pipeline.edit") || !(await canSeeRole(viewer, row.r.id))) throw new HireError("You can't change the panel.");
  const panel = [...new Set(panelIds.filter(Boolean))];
  if (!panel.length) throw new HireError("Keep at least one person on the panel.");
  if (row.c.referrerId && panel.includes(row.c.referrerId)) throw new HireError("Their referrer can't sit on their panel.");
  const done = await db.select({ authorId: feedback.authorId }).from(feedback).where(eq(feedback.interviewId, interviewId));
  const keep = new Set([...panel, ...done.map((d) => d.authorId)]);
  // Dropping someone who still owes feedback on a held round would skip the decision rule: admins only.
  if (row.i.status === "DONE") {
    const before = await db.select({ id: interviewPanel.interviewerId }).from(interviewPanel).where(eq(interviewPanel.interviewId, interviewId));
    if (before.some((b) => !keep.has(b.id)) && !can(viewer, "rules.override")) throw new HireError("Only a Hire admin can take someone off a round they still owe feedback on.");
  }
  await db.transaction(async (tx) => {
    await tx.delete(interviewPanel).where(eq(interviewPanel.interviewId, interviewId));
    await tx.insert(interviewPanel).values([...keep].map((p) => ({ interviewId, interviewerId: p })));
    await audit({ actorId: viewer.id, action: "interview.panel", entity: "interview", entityId: interviewId, changes: { panel: { from: null, to: keep.size } } }, tx);
  });
}

/**
 * An interviewer's scorecard. Only panel members submit, each once; editing later is allowed and logged.
 * Interviews are done once someone submits.
 */
export async function submitFeedback(viewer: Actor, interviewId: string, raw: Record<string, unknown>) {
  const row = await loadInterview(interviewId);
  if (!row) throw new HireError("That interview no longer exists.");
  const [seat] = await db.select({ id: interviewPanel.id }).from(interviewPanel).where(and(eq(interviewPanel.interviewId, interviewId), eq(interviewPanel.interviewerId, viewer.id))).limit(1);
  if (!seat) throw new HireError("Only the panel gives feedback on this round.");
  // Conflict of interest, even if the referral was linked after the panel was set.
  if (row.c.referrerId === viewer.id) throw new HireError("You referred this candidate, so you can't score them.");
  // Once the decision is made, the scorecards behind it stay as they were.
  if (!isOpenStage(row.a.stage)) throw new HireError("This application has been decided, so its scorecards are locked.");
  // You score what you saw: not before the interview, and not an assignment that hasn't come in.
  if (row.i.status === "CANCELLED" || row.i.status === "NO_SHOW") throw new HireError("This round didn't happen, so there's nothing to score.");
  if (row.i.kind === "ASSIGNMENT" ? !row.i.submittedAt && row.i.status !== "DONE" : row.i.status !== "DONE" && (!row.i.scheduledAt || row.i.scheduledAt.getTime() > Date.now())) {
    throw new HireError(row.i.kind === "ASSIGNMENT" ? "Score the assignment once their submission is in." : "Score the interview once it has happened.");
  }
  const settings = await getSettings();
  const points = scorecardFor(settings, row.i.kind);
  const errors: Record<string, string> = {};
  const scores: Record<string, number> = {};
  points.forEach((p, i) => {
    const n = Number(raw[`score_${i}`]);
    if (![1, 2, 3, 4].includes(n)) errors[`score_${i}`] = "Score it 1 to 4.";
    else scores[p.label] = n;
  });
  const overall = String(raw.overall ?? "") as Overall;
  if (!is.overall(overall)) errors.overall = "Your overall call.";
  const strengths = txt(raw.strengths, 3000);
  const concerns = txt(raw.concerns, 3000);
  if (!strengths && !concerns) errors.strengths = "Say what you saw: a strength or a concern, with evidence.";
  if (Object.keys(errors).length) throw new HireError("Finish the scorecard.", errors);
  const [before] = await db.select().from(feedback).where(and(eq(feedback.interviewId, interviewId), eq(feedback.authorId, viewer.id))).limit(1);
  // You can change your scorecard only until someone else on the panel has submitted (after that you've seen theirs).
  if (before) {
    const [other] = await db.select({ id: feedback.id }).from(feedback).where(and(eq(feedback.interviewId, interviewId), sql`${feedback.authorId} <> ${viewer.id}`)).limit(1);
    if (other) throw new HireError("Others on the panel have scored since, so your scorecard is locked. Add anything new as a note on the application.");
  }
  await db.transaction(async (tx) => {
    const values = { scores, overall, strengths, concerns, notes: txt(raw.notes, 3000) };
    if (before) await tx.update(feedback).set({ ...values, editedAt: new Date() }).where(eq(feedback.id, before.id));
    else await tx.insert(feedback).values({ interviewId, authorId: viewer.id, ...values });
    if (row.i.status === "SCHEDULED") await tx.update(interviews).set({ status: "DONE" }).where(eq(interviews.id, interviewId));
    await audit(
      {
        actorId: viewer.id,
        action: before ? "feedback.edit" : "feedback.submit",
        entity: "interview",
        entityId: interviewId,
        changes: before ? { overall: { from: before.overall, to: overall }, scores: { from: before.scores, to: scores } } : { overall: { from: null, to: overall } },
      },
      tx,
    );
  });
}

export type InterviewDetail = NonNullable<Awaited<ReturnType<typeof interviewDetail>>>;

/**
 * One interview as a given person may see it. Feedback is independent: panel members see the others' only after
 * submitting their own. The hiring team (pipeline viewers on the role) see all of it; nobody else sees any.
 */
export async function interviewDetail(viewer: Viewer, id: string) {
  const row = await loadInterview(id);
  if (!row) return null;
  const panel = await db.select().from(interviewPanel).where(eq(interviewPanel.interviewId, id));
  const onPanel = panel.some((p) => p.interviewerId === viewer.id);
  // The referrer never sees feedback on the person they referred, even if they're on the hiring team.
  if (row.c.referrerId === viewer.id) return null;
  const team = can(viewer, "pipeline.view") && (await canSeeRole(viewer, row.r.id));
  if (!onPanel && !team) return null;
  const all = await db.select().from(feedback).where(eq(feedback.interviewId, id)).orderBy(asc(feedback.submittedAt));
  const mine = all.find((f) => f.authorId === viewer.id) ?? null;
  const showOthers = team ? !onPanel || !!mine : !!mine;
  const names = await namesOf([...panel.map((p) => p.interviewerId), row.c.referrerId]);
  return {
    ...row,
    panel: panel.map((p) => ({ id: p.interviewerId, name: names.get(p.interviewerId) ?? "Someone", submitted: all.some((f) => f.authorId === p.interviewerId) })),
    mine,
    others: showOthers ? all.filter((f) => f.authorId !== viewer.id).map((f) => ({ ...f, authorName: names.get(f.authorId) ?? "Someone" })) : [],
    hiddenCount: showOthers ? 0 : all.filter((f) => f.authorId !== viewer.id).length,
    onPanel,
    team,
    referrerName: row.c.referrerId ? (names.get(row.c.referrerId) ?? null) : null,
  };
}

/** Interviews someone is on, upcoming first, with whether they still owe feedback. */
export async function myInterviews(viewer: Viewer, opts: { include?: "open" | "all" } = {}) {
  const rows = await db
    .select({ i: interviews, a: applications, c: candidates, r: roles })
    .from(interviewPanel)
    .innerJoin(interviews, eq(interviews.id, interviewPanel.interviewId))
    .innerJoin(applications, eq(applications.id, interviews.applicationId))
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .innerJoin(roles, eq(roles.id, applications.roleId))
    .where(and(eq(interviewPanel.interviewerId, viewer.id), inArray(interviews.status, opts.include === "all" ? ["SCHEDULED", "DONE", "NO_SHOW", "CANCELLED"] : ["SCHEDULED", "DONE"])))
    .orderBy(asc(sql`coalesce(${interviews.scheduledAt}, ${interviews.dueOn}::timestamptz)`));
  if (!rows.length) return [];
  const fb = await db.select({ interviewId: feedback.interviewId }).from(feedback).where(and(eq(feedback.authorId, viewer.id), inArray(feedback.interviewId, rows.map((r) => r.i.id))));
  const given = new Set(fb.map((f) => f.interviewId));
  return rows
    .map((r) => ({ ...r, given: given.has(r.i.id) }))
    .filter((r) => opts.include === "all" || (isOpenStage(r.a.stage) && !r.given) || r.i.status === "SCHEDULED");
}

/** Every interview on an application with its panel and (for the hiring team) the feedback summary. */
export async function applicationInterviews(appId: string, viewer: Viewer, referrerId: string | null = null) {
  const ivs = await db.select().from(interviews).where(eq(interviews.applicationId, appId)).orderBy(asc(sql`coalesce(${interviews.scheduledAt}, ${interviews.createdAt})`));
  if (!ivs.length) return [];
  const panel = await db.select().from(interviewPanel).where(inArray(interviewPanel.interviewId, ivs.map((i) => i.id)));
  const fb = await db.select().from(feedback).where(inArray(feedback.interviewId, ivs.map((i) => i.id)));
  const names = await namesOf([...panel.map((p) => p.interviewerId)]);
  return ivs.map((i) => {
    const seats = panel.filter((p) => p.interviewId === i.id);
    // Only the overall call leaves the server, and only to people allowed to see it: not the referrer, and not a
    // panelist who still owes their own scorecard on this round.
    const owes = seats.some((p) => p.interviewerId === viewer.id) && !fb.some((f) => f.interviewId === i.id && f.authorId === viewer.id);
    const hide = owes || referrerId === viewer.id;
    return {
      ...i,
      panel: seats.map((p) => {
        const f = fb.find((x) => x.interviewId === i.id && x.authorId === p.interviewerId);
        return { id: p.interviewerId, name: names.get(p.interviewerId) ?? "Someone", submitted: !!f, overall: f && !hide ? f.overall : null };
      }),
    };
  });
}

// ── Application detail ──────────────────────────────────────────────────

export async function getApplication(viewer: Viewer, id: string) {
  const row = await loadApp(id);
  if (!row || !can(viewer, "pipeline.view") || !(await canSeeRole(viewer, row.r.id))) return null;
  const [events, ivs, offerRows, blockers] = await Promise.all([
    db.select().from(stageEvents).where(eq(stageEvents.applicationId, id)).orderBy(desc(stageEvents.at)),
    applicationInterviews(id, viewer, row.c.referrerId),
    db.select().from(offers).where(eq(offers.applicationId, id)).orderBy(desc(offers.createdAt)),
    decisionBlockers(id),
  ]);
  const names = await namesOf([...events.map((e) => e.byId), row.a.ownerId, row.c.referrerId, ...offerRows.map((o) => o.approvedById)]);
  return { ...row, events, interviews: ivs, offers: offerRows, blockers, names };
}

/** The board for one role: every application with its candidate, newest movement first within a stage. */
export async function roleBoard(viewer: Viewer, roleId: string) {
  if (!(await canSeeRole(viewer, roleId))) return [];
  const rows = await db
    .select({ a: applications, c: candidates })
    .from(applications)
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .where(eq(applications.roleId, roleId))
    .orderBy(desc(applications.stageChangedAt));
  if (!rows.length) return [];
  const ivs = await db
    .select({ applicationId: interviews.applicationId, status: interviews.status, scheduledAt: interviews.scheduledAt, id: interviews.id })
    .from(interviews)
    .where(inArray(interviews.applicationId, rows.map((r) => r.a.id)));
  const fb = ivs.length ? await db.select({ interviewId: feedback.interviewId, authorId: feedback.authorId, overall: feedback.overall }).from(feedback).where(inArray(feedback.interviewId, ivs.map((i) => i.id))) : [];
  // Independent feedback: where this person still owes a scorecard, they don't see the panel's calls.
  const seats = ivs.length ? await db.select({ interviewId: interviewPanel.interviewId }).from(interviewPanel).where(and(eq(interviewPanel.interviewerId, viewer.id), inArray(interviewPanel.interviewId, ivs.map((i) => i.id)))) : [];
  const owes = new Set(seats.map((x) => x.interviewId).filter((id) => !fb.some((f) => f.interviewId === id && f.authorId === viewer.id)));
  return rows.map((r) => {
    const mine = ivs.filter((i) => i.applicationId === r.a.id);
    const hidden = mine.some((i) => owes.has(i.id)) || r.c.referrerId === viewer.id;
    const votes = hidden ? [] : fb.filter((f) => mine.some((i) => i.id === f.interviewId)).map((f) => f.overall);
    const next = mine.filter((i) => i.status === "SCHEDULED" && i.scheduledAt && i.scheduledAt > new Date()).sort((x, y) => x.scheduledAt!.getTime() - y.scheduledAt!.getTime())[0];
    return { ...r, votes, nextInterview: next?.scheduledAt ?? null };
  });
}

// ── Offers ──────────────────────────────────────────────────────────────

export async function draftOffer(viewer: Actor, appId: string, raw: Record<string, unknown>) {
  if (!can(viewer, "offers.edit")) throw new HireError("Only recruiters and admins make offers.");
  const row = await requireEditable(viewer, appId);
  if (row.a.stage !== "OFFER") throw new HireError("Move them to Offer first (that checks the feedback is in).");
  const [live] = await db.select({ code: offers.code }).from(offers).where(and(eq(offers.applicationId, appId), inArray(offers.status, ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT"]))).limit(1);
  if (live) throw new HireError(`${live.code} is still live. Withdraw it before making another.`);
  const errors: Record<string, string> = {};
  const pay = Number(String(raw.monthlyPay ?? "").replace(/[,₹\s]/g, ""));
  if (!Number.isFinite(pay) || pay < 0 || pay > 10_000_000) errors.monthlyPay = "Whole rupees a month.";
  if (row.r.employmentType === "PAID_INTERN" && pay <= 0) errors.monthlyPay = "A paid intern needs a stipend.";
  const joiningDate = txt(raw.joiningDate, 10);
  if (!joiningDate || !/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) errors.joiningDate = "When do they join?";
  const endDate = txt(raw.endDate, 10);
  if (row.r.kind === "INTERN" && !endDate) errors.endDate = "When does the internship end?";
  if (endDate && joiningDate && endDate <= joiningDate) errors.endDate = "Ends before it starts.";
  if (Object.keys(errors).length) throw new HireError("Check the highlighted fields.", errors);
  const [{ n: hiredOnRole }] = await db.select({ n: sql<number>`count(*)::int` }).from(applications).where(and(eq(applications.roleId, row.r.id), eq(applications.stage, "HIRED")));
  const [{ n: offersOut }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(offers)
    .innerJoin(applications, eq(applications.id, offers.applicationId))
    .where(and(eq(applications.roleId, row.r.id), inArray(offers.status, ["PENDING_APPROVAL", "APPROVED", "SENT"])));
  if (hiredOnRole + offersOut >= row.r.headcount && !can(viewer, "rules.override")) {
    throw new HireError(`${row.r.code} hires ${row.r.headcount}: ${hiredOnRole} hired and ${offersOut} offer${offersOut === 1 ? "" : "s"} out already. Raise the headcount, or ask a Hire admin.`);
  }
  const s = await getSettings();
  const budget = row.r.budgetLineId ? (await budgetLines()).find((b) => b.lineId === row.r.budgetLineId) : undefined;
  const reasons = approvalReasons({
    monthlyPay: Math.round(pay),
    employmentType: row.r.employmentType,
    payMax: row.r.payMax,
    budgetMonthly: budget ? budget.monthlyCost : null,
    approvalAbove: s.approval_above,
    approveAllFte: s.approve_all_fte,
  });
  const offer = await db.transaction(async (tx) => {
    const code = await nextCode("OF", 3, tx);
    const [o] = await tx
      .insert(offers)
      .values({
        code,
        applicationId: appId,
        status: reasons.length ? "PENDING_APPROVAL" : "APPROVED",
        monthlyPay: Math.round(pay),
        joiningDate: joiningDate!,
        endDate,
        approvalReasons: reasons,
        letterUrl: link(raw.letterUrl, "letterUrl"),
        notes: txt(raw.notes, 1000),
        createdById: viewer.id,
      })
      .returning();
    await audit({ actorId: viewer.id, action: "offer.create", entity: "offer", entityId: o.id, changes: { pay: { from: null, to: o.monthlyPay }, status: { from: null, to: o.status } } }, tx);
    return o;
  });
  if (reasons.length) await askForApproval(offer.id, row.c.fullName, row.r.code, reasons, viewer);
  return offer;
}

/** A Pit to-do for whoever approves offers. */
async function askForApproval(offerId: string, candidateName: string, roleCode: string, reasons: string[], viewer: Actor) {
  const s = await getSettings();
  const [approver] = s.approver_id ? await db.select({ email: peopleV.workEmail }).from(peopleV).where(eq(peopleV.id, s.approver_id)).limit(1) : [];
  const owner = approver?.email;
  await send({
    target: "PIT",
    path: "/api/internal/items",
    key: `pit:offer-approval:${offerId}`,
    label: `Ask for approval of ${candidateName}'s offer in Pit`,
    by: viewer.name,
    body: {
      title: `Approve the offer for ${candidateName} (${roleCode})`,
      space: s.pit_space,
      description: `Needs approval because:\n- ${reasons.join("\n- ")}\n\nApprove or send back in Hire (link below).`,
      ...(owner ? { ownerEmail: owner } : {}),
      priority: "high",
      type: "decision",
      tags: ["hire", "offer"],
      sourceUrl: `${hireOrigin()}/offers`,
      requestedByEmail: viewer.email,
    },
  });
}

type OfferAction = "approve" | "send_back" | "sent" | "accepted" | "declined" | "withdraw";

/** Moves an offer along. Accepting hires them: the application goes to Hired and People gets a joiner. */
export async function offerAction(viewer: Actor, offerId: string, action: OfferAction, raw: Record<string, unknown> = {}) {
  const [o] = await db.select().from(offers).where(eq(offers.id, offerId)).limit(1);
  if (!o) throw new HireError("That offer no longer exists.");
  const row = await loadApp(o.applicationId);
  if (!row || !(await canSeeRole(viewer, row.r.id))) throw new HireError("That offer no longer exists.");
  const need = action === "approve" || action === "send_back" ? "offers.approve" : "offers.edit";
  if (!can(viewer, need)) throw new HireError(need === "offers.approve" ? "Only a Hire admin approves offers." : "Only recruiters and admins handle offers.");
  const allowed: Record<OfferAction, string[]> = {
    approve: ["PENDING_APPROVAL"],
    send_back: ["PENDING_APPROVAL"],
    sent: ["APPROVED"],
    accepted: ["SENT", "APPROVED"],
    declined: ["SENT", "APPROVED"],
    withdraw: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT"],
  };
  if (!allowed[action].includes(o.status)) throw new HireError("That offer has already moved on. Refresh the page.");
  if (row.c.referrerId === viewer.id && action !== "withdraw") throw new HireError("You referred this candidate, so someone else handles their offer.");
  if (action === "accepted") {
    if (row.a.stage !== "OFFER") throw new HireError("Their application isn't at Offer any more. Move it back to Offer first.");
    if (row.r.status === "CLOSED") throw new HireError(`${row.r.code} is closed.`);
    const [elsewhere] = await db
      .select({ code: roles.code })
      .from(applications)
      .innerJoin(roles, eq(roles.id, applications.roleId))
      .where(and(eq(applications.candidateId, row.c.id), eq(applications.stage, "HIRED")))
      .limit(1);
    if (elsewhere) throw new HireError(`They're already hired for ${elsewhere.code}.`);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(applications).where(and(eq(applications.roleId, row.r.id), eq(applications.stage, "HIRED")));
    if (n >= row.r.headcount && !can(viewer, "rules.override")) throw new HireError(`${row.r.code} already has its ${row.r.headcount} hire${row.r.headcount === 1 ? "" : "s"}. Raise the headcount, or ask a Hire admin.`);
  }
  // Four eyes: whoever made an offer that needs approval can't approve it.
  if (action === "approve" && o.createdById === viewer.id && !(await getSettings()).allow_self_approval) throw new HireError("You made this offer, so another admin approves it.");
  const next = { approve: "APPROVED", send_back: "WITHDRAWN", sent: "SENT", accepted: "ACCEPTED", declined: "DECLINED", withdraw: "WITHDRAWN" }[action] as typeof o.status;
  const reason = txt(raw.reason, 300);
  if ((action === "declined" || action === "send_back") && !reason) throw new HireError("Say why.", { reason: "Say why." });
  await db.transaction(async (tx) => {
    // Only from the status we checked: a second click (or a second person) finds it already moved.
    const moved = await tx
      .update(offers)
      .set({
        status: next,
        ...(action === "approve" ? { approvedById: viewer.id, approvedAt: new Date() } : {}),
        ...(action === "sent" ? { sentAt: new Date(), letterUrl: link(raw.letterUrl, "letterUrl") ?? o.letterUrl } : {}),
        ...(action === "accepted" || action === "declined" ? { respondedAt: new Date() } : {}),
        ...(action === "declined" || action === "send_back" ? { declineReason: reason } : {}),
      })
      .where(and(eq(offers.id, offerId), eq(offers.status, o.status)))
      .returning({ id: offers.id });
    if (!moved.length) throw new HireError("That offer has just been changed by someone else. Refresh the page.");
    if (action === "accepted") {
      await tx.update(applications).set({ stage: "HIRED", furthestStage: "HIRED", stageChangedAt: new Date(), hiredAt: new Date() }).where(eq(applications.id, row.a.id));
      await tx.insert(stageEvents).values({ applicationId: row.a.id, fromStage: row.a.stage, toStage: "HIRED", note: `Accepted ${o.code}`, byId: viewer.id });
      await tx.update(candidates).set({ retainUntil: null }).where(eq(candidates.id, row.c.id));
      // Hired here means out of every other process: close their other open applications and offers.
      const others = await tx
        .select({ id: applications.id, stage: applications.stage })
        .from(applications)
        .where(and(eq(applications.candidateId, row.c.id), sql`${applications.id} <> ${row.a.id}`, sql`${applications.stage} not in ('HIRED','REJECTED','WITHDRAWN')`));
      for (const x of others) {
        await tx.update(applications).set({ stage: "WITHDRAWN", withdrawnBy: "US", stageChangedAt: new Date() }).where(eq(applications.id, x.id));
        await tx.insert(stageEvents).values({ applicationId: x.id, fromStage: x.stage, toStage: "WITHDRAWN", note: `Hired for ${row.r.code}`, byId: viewer.id });
        await tx.update(offers).set({ status: "WITHDRAWN" }).where(and(eq(offers.applicationId, x.id), inArray(offers.status, ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT"])));
      }
      // A filled role stops taking people.
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(applications).where(and(eq(applications.roleId, row.r.id), eq(applications.stage, "HIRED")));
      if (n >= row.r.headcount && row.r.status === "OPEN") await tx.update(roles).set({ status: "FILLED" }).where(eq(roles.id, row.r.id));
    }
    if (action === "declined") {
      await tx.update(applications).set({ stage: "WITHDRAWN", withdrawnBy: "THEM", stageChangedAt: new Date() }).where(eq(applications.id, row.a.id));
      await tx.insert(stageEvents).values({ applicationId: row.a.id, fromStage: row.a.stage, toStage: "WITHDRAWN", note: `Declined ${o.code}: ${reason}`, byId: viewer.id });
      await refreshRetention(row.c.id, tx);
    }
    await audit({ actorId: viewer.id, action: `offer.${action}`, entity: "offer", entityId: offerId, changes: { status: { from: o.status, to: next }, ...(reason ? { reason: { from: null, to: reason } } : {}) } }, tx);
  });
  if (action === "accepted") await handOver(offerId, viewer.name);
  if (action === "declined") await syncReferral(row.a.id, viewer.name);
}

/**
 * The hand-over: People creates the joiner (onboarding employee) or links the person who's already there. Once People
 * answers with the employee, the referral is marked Hired. Safe to call again: People de-duplicates on the key.
 */
export async function handOver(offerId: string, by: string | null) {
  const [o] = await db.select().from(offers).where(eq(offers.id, offerId)).limit(1);
  if (!o || o.status !== "ACCEPTED") return;
  const row = await loadApp(o.applicationId);
  if (!row) return;
  if (!o.employeeId) {
    const call = await send({
      target: "PEOPLE",
      path: "/api/internal/joiners",
      key: `joiner:${o.id}`,
      label: `Add ${row.c.fullName} to AntBox People as a joiner`,
      by,
      body: {
        source: "hire",
        hire_offer_code: o.code,
        hire_candidate_code: row.c.code,
        existing_employee_id: row.c.employeeId,
        full_name: row.c.fullName,
        personal_email: row.c.email,
        mobile: row.c.mobile,
        type: row.r.employmentType,
        designation: row.r.title,
        cohort: row.r.cohort,
        manager_id: row.r.hiringManagerId,
        joining_date: o.joiningDate,
        internship_start: row.r.kind === "INTERN" ? o.joiningDate : null,
        internship_end: o.endDate,
        monthly_pay: o.monthlyPay,
        // Intern intakes join the bench; Trail places them with clients from there.
        bench: row.r.kind === "INTERN",
        referral_id: row.c.referralId,
      },
    });
    const id = typeof call?.response?.id === "string" ? call.response.id : null;
    if (!id) return; // waits in the outbox; settleHandOvers() finishes it
    const code = typeof call?.response?.employee_code === "string" ? call.response.employee_code : null;
    await db.update(offers).set({ employeeId: id, employeeCode: code }).where(eq(offers.id, o.id));
    await db.update(candidates).set({ employeeId: id }).where(eq(candidates.id, row.c.id));
    o.employeeId = id;
  }
  if (row.c.referralId) {
    await send({
      target: "PEOPLE",
      path: `/api/internal/referrals/${row.c.referralId}/hired`,
      key: `referral-hired:${row.c.referralId}`,
      label: `Tell ${row.c.fullName}'s referrer they were hired`,
      by,
      body: { employee_id: o.employeeId },
    });
  }
}

/** Accepted offers People hasn't confirmed yet: try again (the cron and the Offers page call this). */
export async function settleHandOvers() {
  const waiting = await db.select({ id: offers.id }).from(offers).where(and(eq(offers.status, "ACCEPTED"), isNull(offers.employeeId))).limit(50);
  for (const w of waiting) await handOver(w.id, null);
  return waiting.length;
}

/** Offers needing a hand: waiting approval, approved but not sent, sent and waiting for an answer. */
export async function listOffers(viewer: Viewer, opts: { all?: boolean } = {}) {
  if (!can(viewer, "offers.view")) return [];
  const rows = await db
    .select({ o: offers, a: applications, c: candidates, r: roles })
    .from(offers)
    .innerJoin(applications, eq(applications.id, offers.applicationId))
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .innerJoin(roles, eq(roles.id, applications.roleId))
    .where(opts.all ? undefined : inArray(offers.status, ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT", "ACCEPTED"]))
    .orderBy(desc(offers.createdAt))
    .limit(300);
  const out = [];
  for (const r of rows) if (await canSeeRole(viewer, r.r.id)) out.push(r);
  return opts.all ? out : out.filter((r) => r.o.status !== "ACCEPTED" || !r.o.employeeId || Date.now() - (r.o.respondedAt?.getTime() ?? 0) < 14 * 86_400_000);
}
