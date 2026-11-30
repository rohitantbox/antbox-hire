import "server-only";
import { and, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, feedback, interviewPanel, interviews, offers, roles, stageEvents, universities } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";
import { median, pct } from "@/lib/rules";
import { CANDIDATE_SOURCES, FLOW, isPositive, REJECT_REASONS, stageIndex, type ApplicationStage, type CandidateSource, type RoleKind } from "@/lib/values";
import { namesOf } from "./people";
import { budgetLines, demand } from "./roles";
import { listCohorts, planOf } from "./cohorts";
import { visibleRoleIds } from "./scope";

const DAY = 86_400_000;

export type Range = { days: number; kind: RoleKind | "ALL" };

/** Hiring numbers over applications started in the window. Screens only; no tables of their own. */
export async function insights(viewer: Viewer, range: Range) {
  if (!can(viewer, "insights.view")) return null;
  const ids = await visibleRoleIds(viewer);
  if (ids && !ids.length) return null;
  const since = new Date(Date.now() - range.days * DAY);
  const rows = await db
    .select({ a: applications, source: candidates.source, universityId: candidates.universityId, universityName: universities.name, referrerId: candidates.referrerId, kind: roles.kind, roleCode: roles.code })
    .from(applications)
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .innerJoin(roles, eq(roles.id, applications.roleId))
    .leftJoin(universities, eq(universities.id, candidates.universityId))
    .where(and(gte(applications.createdAt, since), ids ? inArray(applications.roleId, ids) : undefined, range.kind === "ALL" ? undefined : eq(roles.kind, range.kind)));
  const appIds = rows.map((r) => r.a.id);
  const reached = (s: ApplicationStage) => rows.filter((r) => (r.a.stage === "HIRED" ? 5 : stageIndex(r.a.furthestStage)) >= stageIndex(s)).length;

  // Funnel: how many reached each stage, and the step-to-step conversion.
  const funnel = FLOW.map((s, i) => {
    const n = reached(s);
    const prev = i ? reached(FLOW[i - 1]) : n;
    return { stage: s, n, fromPrev: i ? pct(n, prev) : null };
  });

  // By source and by university.
  const bySource = (Object.keys(CANDIDATE_SOURCES) as CandidateSource[])
    .map((src) => {
      const mine = rows.filter((r) => r.source === src);
      const interviewed = mine.filter((r) => r.a.stage === "HIRED" || stageIndex(r.a.furthestStage) >= stageIndex("INTERVIEW")).length;
      const hired = mine.filter((r) => r.a.stage === "HIRED").length;
      return { source: src, applications: mine.length, interviewed, hired, rate: pct(hired, mine.length) };
    })
    .filter((s) => s.applications)
    .sort((a, b) => b.applications - a.applications);
  const uniMap = new Map<string, { id: string; name: string; applications: number; hired: number; offered: number }>();
  for (const r of rows) {
    if (!r.universityId) continue;
    const u = uniMap.get(r.universityId) ?? { id: r.universityId, name: r.universityName ?? "?", applications: 0, hired: 0, offered: 0 };
    u.applications++;
    if (r.a.stage === "HIRED") u.hired++;
    if (r.a.stage === "HIRED" || stageIndex(r.a.furthestStage) >= stageIndex("OFFER")) u.offered++;
    uniMap.set(r.universityId, u);
  }
  const byUniversity = [...uniMap.values()].map((u) => ({ ...u, rate: pct(u.hired, u.applications) })).sort((a, b) => b.hired - a.hired || b.applications - a.applications);

  // Speed: days to hire, and days in each stage (from the stage history).
  const hired = rows.filter((r) => r.a.stage === "HIRED" && r.a.hiredAt);
  const daysToHire = median(hired.map((r) => Math.round((r.a.hiredAt!.getTime() - r.a.createdAt.getTime()) / DAY)));
  const events = appIds.length ? await db.select().from(stageEvents).where(inArray(stageEvents.applicationId, appIds)).orderBy(stageEvents.at) : [];
  const spent = new Map<ApplicationStage, number[]>();
  const byApp = new Map<string, typeof events>();
  for (const e of events) byApp.set(e.applicationId, [...(byApp.get(e.applicationId) ?? []), e]);
  for (const list of byApp.values()) {
    for (let i = 0; i < list.length; i++) {
      const end = list[i + 1]?.at ?? (["HIRED", "REJECTED", "WITHDRAWN"].includes(list[i].toStage) ? null : new Date());
      if (!end) continue;
      const d = (end.getTime() - list[i].at.getTime()) / DAY;
      spent.set(list[i].toStage, [...(spent.get(list[i].toStage) ?? []), d]);
    }
  }
  const timeInStage = FLOW.slice(0, 5).map((s) => ({ stage: s, days: median((spent.get(s) ?? []).map((d) => Math.round(d * 10) / 10)) }));

  // Offers.
  const offerRows = appIds.length ? await db.select().from(offers).where(inArray(offers.applicationId, appIds)) : [];
  const accepted = offerRows.filter((o) => o.status === "ACCEPTED").length;
  const declined = offerRows.filter((o) => o.status === "DECLINED").length;
  const offerStats = { made: offerRows.filter((o) => o.status !== "WITHDRAWN" || o.sentAt).length, accepted, declined, acceptance: pct(accepted, accepted + declined), declineReasons: offerRows.filter((o) => o.status === "DECLINED").map((o) => o.declineReason ?? "") };

  // Why people didn't proceed.
  const rejected = rows.filter((r) => r.a.stage === "REJECTED");
  const rejectReasons = Object.entries(REJECT_REASONS)
    .map(([k, label]) => ({ reason: label, n: rejected.filter((r) => r.a.rejectReason === k).length, atStage: rejected.filter((r) => r.a.rejectReason === k).map((r) => r.a.furthestStage) }))
    .filter((r) => r.n)
    .sort((a, b) => b.n - a.n);

  // Interviewers: how often they say yes, against the rest of the panel on the same interviews.
  const ivs = appIds.length ? await db.select({ id: interviews.id }).from(interviews).where(inArray(interviews.applicationId, appIds)) : [];
  const fb = ivs.length ? await db.select().from(feedback).where(inArray(feedback.interviewId, ivs.map((i) => i.id))) : [];
  const owed = ivs.length ? await db.select().from(interviewPanel).where(inArray(interviewPanel.interviewId, ivs.map((i) => i.id))) : [];
  const people = [...new Set(fb.map((f) => f.authorId))];
  const names = await namesOf([...people, ...rows.map((r) => r.referrerId)]);
  const interviewers = people
    .map((id) => {
      const mine = fb.filter((f) => f.authorId === id);
      const others = fb.filter((f) => f.authorId !== id && mine.some((m) => m.interviewId === f.interviewId));
      const late = owed.filter((p) => p.interviewerId === id && !fb.some((f) => f.interviewId === p.interviewId && f.authorId === id)).length;
      return { id, name: names.get(id) ?? "Someone", given: mine.length, yes: pct(mine.filter((f) => isPositive(f.overall)).length, mine.length), panelYes: pct(others.filter((f) => isPositive(f.overall)).length, others.length), owed: late };
    })
    // Per-person rates reveal individual votes when there are few: only with enough scorecards, and only to people who see every role.
    .filter((i) => can(viewer, "pipeline.all") && i.given >= 5)
    .sort((a, b) => b.given - a.given);

  // Referrals: who refers, and how far their people get. No bonus; this is a thank-you list.
  const refMap = new Map<string, { id: string; name: string; referred: number; hired: number }>();
  for (const r of rows) {
    if (!r.referrerId) continue;
    const x = refMap.get(r.referrerId) ?? { id: r.referrerId, name: names.get(r.referrerId) ?? "Someone", referred: 0, hired: 0 };
    x.referred++;
    if (r.a.stage === "HIRED") x.hired++;
    refMap.set(r.referrerId, x);
  }
  const referrers = [...refMap.values()].sort((a, b) => b.hired - a.hired || b.referred - a.referred);

  return { total: rows.length, funnel, bySource, byUniversity, daysToHire, hiredCount: hired.length, timeInStage, offerStats, rejectReasons, interviewers, referrers };
}

/** Plan against reality: Finance's budget lines and Trail's demand next to what the pipeline holds. */
export async function planVsPipeline(viewer: Viewer) {
  // Company-wide: budget lines, client demand and every role. Not for people who only see some roles.
  if (!can(viewer, "pipeline.all")) return null;
  const [budget, need, live, opps] = await Promise.all([
    budgetLines(),
    demand(),
    db
      .select({ id: roles.id, code: roles.code, title: roles.title, kind: roles.kind, headcount: roles.headcount, status: roles.status, budgetLineId: roles.budgetLineId, demandCode: roles.demandCode })
      .from(roles)
      .where(inArray(roles.status, ["OPEN", "ON_HOLD", "FILLED", "DRAFT"])),
    listCohorts(viewer, {}),
  ]);
  // The hiring plan: cohort targets totalled per cycle, and per track within each cycle.
  const byCycle = new Map<string, typeof opps>();
  for (const c of opps) byCycle.set(c.cycle, [...(byCycle.get(c.cycle) ?? []), c]);
  const plan = [...byCycle.entries()].map(([cycle, list]) => {
    const tracksIn = new Map<string, typeof list>();
    for (const c of list) tracksIn.set(c.trackName ?? "No track", [...(tracksIn.get(c.trackName ?? "No track") ?? []), c]);
    return {
      cycle,
      cohorts: list.length,
      universities: new Set(list.map((c) => c.universityId)).size,
      plan: planOf(list),
      tracks: [...tracksIn.entries()].map(([track, l]) => ({ track, cohorts: l.length, plan: planOf(l) })).sort((a, b) => b.plan.target - a.plan.target),
    };
  });
  const counts = live.length
    ? await db
        .select({ roleId: applications.roleId, stage: applications.stage })
        .from(applications)
        .where(inArray(applications.roleId, live.map((r) => r.id)))
    : [];
  const roleStats = live.map((r) => {
    const mine = counts.filter((c) => c.roleId === r.id);
    return { ...r, hired: mine.filter((m) => m.stage === "HIRED").length, inOffer: mine.filter((m) => m.stage === "OFFER").length, inPipeline: mine.filter((m) => !["HIRED", "REJECTED", "WITHDRAWN"].includes(m.stage)).length };
  });
  return {
    budget: budget.map((b) => ({ ...b, roles: roleStats.filter((r) => r.budgetLineId === b.lineId) })),
    unbudgeted: roleStats.filter((r) => r.kind === "INTERNAL" && r.status !== "FILLED" && !r.budgetLineId),
    demand: need.map((d) => ({ ...d, roles: roleStats.filter((r) => r.demandCode === d.code) })),
    plan,
    connected: { finance: budget.length > 0, trail: need.length > 0 },
  };
}
