import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { offers } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";
import { myInterviews } from "./pipeline";
import { listReferrals } from "./referrals";

export type NavSummary = { interviews: number; feedbackOwed: number; referrals: number; approvals: number };

/** The small counts the sidebar shows. Cheap queries only: every page loads it. */
export async function navSummary(viewer: Viewer): Promise<NavSummary> {
  const [mine, refs, approvals] = await Promise.all([
    myInterviews(viewer),
    can(viewer, "referrals.triage") ? listReferrals(viewer) : Promise.resolve([]),
    can(viewer, "offers.approve")
      ? db
          .select({ n: sql<number>`count(*)::int` })
          .from(offers)
          .where(and(eq(offers.status, "PENDING_APPROVAL"), inArray(offers.status, ["PENDING_APPROVAL"])))
          .then((r) => r[0]?.n ?? 0)
      : Promise.resolve(0),
  ]);
  const now = Date.now();
  return {
    interviews: mine.filter((r) => r.i.status === "SCHEDULED" && r.i.scheduledAt && r.i.scheduledAt.getTime() > now).length,
    feedbackOwed: mine.filter((r) => !r.given && (r.i.status === "DONE" || (r.i.scheduledAt && r.i.scheduledAt.getTime() < now) || r.i.submittedAt)).length,
    referrals: refs.filter((r) => r.waiting).length,
    approvals,
  };
}
