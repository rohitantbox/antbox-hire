import "server-only";
import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, roles } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";
import { dueForErasure } from "./candidates";
import { listOffers, myInterviews } from "./pipeline";
import { waitingTooLong } from "./referrals";
import { visibleRoleIds } from "./scope";
import { getSettings } from "./settings";
import { campusAgenda } from "./universities";
import { cycles, listCohorts, planOf } from "./cohorts";

/** The newest hiring cycle's plan: what the campus cohorts add up to. */
async function currentPlan(viewer: Viewer) {
  if (!can(viewer, "universities.view")) return null;
  const [cycle] = await cycles();
  if (!cycle) return null;
  const list = await listCohorts(viewer, { cycle });
  const plan = planOf(list);
  return { cycle, plan, open: plan.open };
}

/** Applications sitting in one open stage longer than the setting, oldest first. */
export async function stuckApplications(viewer: Viewer) {
  if (!can(viewer, "pipeline.view")) return [];
  const ids = await visibleRoleIds(viewer);
  if (ids && !ids.length) return [];
  const s = await getSettings();
  const cutoff = new Date(Date.now() - s.stuck_after_days * 86_400_000);
  return db
    .select({ a: applications, name: candidates.fullName, roleCode: roles.code, roleTitle: roles.title })
    .from(applications)
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .innerJoin(roles, eq(roles.id, applications.roleId))
    .where(and(inArray(applications.stage, ["APPLIED", "SCREENING", "ASSIGNMENT", "INTERVIEW"]), lt(applications.stageChangedAt, cutoff), ids ? inArray(applications.roleId, ids) : undefined, sql`${roles.status} in ('OPEN','ON_HOLD')`))
    .orderBy(asc(applications.stageChangedAt))
    .limit(30);
}

/** Everything the home screen shows, for one person. */
export async function today(viewer: Viewer) {
  const s = await getSettings();
  const [interviews, stuck, offers, referrals, campus, erase, plan] = await Promise.all([
    myInterviews(viewer),
    stuckApplications(viewer),
    listOffers(viewer),
    can(viewer, "referrals.triage") ? waitingTooLong(viewer).then(async (late) => ({ late, all: late })) : Promise.resolve({ late: [], all: [] }),
    campusAgenda(viewer),
    can(viewer, "candidates.edit") ? dueForErasure(viewer) : Promise.resolve([]),
    currentPlan(viewer),
  ]);
  const now = Date.now();
  const dueMs = s.feedback_due_hours * 3_600_000;
  const upcoming = interviews.filter((r) => r.i.status === "SCHEDULED" && r.i.kind !== "ASSIGNMENT" && r.i.scheduledAt && r.i.scheduledAt.getTime() > now - 2 * 3_600_000);
  const owed = interviews.filter((r) => !r.given && (r.i.status === "DONE" || (r.i.scheduledAt && r.i.scheduledAt.getTime() < now) || (r.i.kind === "ASSIGNMENT" && r.i.submittedAt)));
  const lateFeedback = owed.filter((r) => {
    const t = r.i.scheduledAt?.getTime() ?? r.i.submittedAt?.getTime() ?? null;
    return t !== null && now - t > dueMs;
  });
  const toApprove = can(viewer, "offers.approve") ? offers.filter((o) => o.o.status === "PENDING_APPROVAL") : [];
  const toSend = offers.filter((o) => o.o.status === "APPROVED");
  const waitingAnswer = offers.filter((o) => o.o.status === "SENT");
  const handOver = offers.filter((o) => o.o.status === "ACCEPTED" && !o.o.employeeId);
  return { upcoming, owed, lateFeedback, stuck, toApprove, toSend, waitingAnswer, handOver, referralsLate: referrals.late, campus, erase, plan };
}
