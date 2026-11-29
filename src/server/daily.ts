import "server-only";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, cohorts, feedback, interviewPanel, interviews, roles, universities } from "@/db/schema";
import { OPEN_COHORT } from "@/lib/values";
import { peopleV } from "@/db/views";
import { todayIST } from "@/lib/dates";
import { hireOrigin } from "./links";
import { retryUnsent, send } from "./outbox";
import { settleHandOvers } from "./pipeline";
import { getSettings } from "./settings";

/**
 * The daily job (Vercel cron): retry calls other apps didn't accept, finish hand-overs to People, and raise Pit to-dos
 * for work that's overdue. Each to-do is sent once (the outbox key), so running it twice changes nothing.
 */
export async function runDaily() {
  const s = await getSettings();
  const retried = await retryUnsent();
  const handOvers = await settleHandOvers();
  const origin = hireOrigin();
  let todos = 0;

  // Feedback overdue: one to-do per interviewer per interview.
  const cutoff = new Date(Date.now() - s.feedback_due_hours * 3_600_000);
  const owed = await db
    .select({ ivId: interviews.id, ivName: interviews.name, who: interviewPanel.interviewerId, email: peopleV.workEmail, candidate: candidates.fullName, roleCode: roles.code })
    .from(interviewPanel)
    .innerJoin(interviews, eq(interviews.id, interviewPanel.interviewId))
    .innerJoin(applications, eq(applications.id, interviews.applicationId))
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .innerJoin(roles, eq(roles.id, applications.roleId))
    .leftJoin(peopleV, eq(peopleV.id, interviewPanel.interviewerId))
    .leftJoin(feedback, and(eq(feedback.interviewId, interviews.id), eq(feedback.authorId, interviewPanel.interviewerId)))
    .where(and(isNull(feedback.id), inArray(interviews.status, ["SCHEDULED", "DONE"]), lt(sql`coalesce(${interviews.submittedAt}, ${interviews.scheduledAt})`, cutoff), sql`${applications.stage} not in ('HIRED','REJECTED','WITHDRAWN')`));
  for (const o of owed) {
    await send({
      target: "PIT",
      path: "/api/internal/items",
      key: `pit:feedback:${o.ivId}:${o.who}`,
      label: `Feedback reminder for ${o.candidate}`,
      body: {
        title: `Feedback for ${o.candidate}: ${o.ivName} (${o.roleCode})`,
        space: s.pit_space,
        description: "The decision waits for your scorecard. Fill it in Hire (link below), then close this.",
        ...(o.email ? { ownerEmail: o.email, dueOn: todayIST() } : {}),
        priority: "high",
        tags: ["hire", "feedback"],
        sourceUrl: `${origin}/interviews/${o.ivId}`,
      },
    });
    todos++;
  }

  // University next steps due today or earlier: one to-do per step and date.
  const due = await db
    .select({ u: universities, email: peopleV.workEmail })
    .from(universities)
    .leftJoin(peopleV, eq(peopleV.id, universities.ownerId))
    .where(and(sql`${universities.nextStepOn} <= ${todayIST()}`, sql`${universities.stage} <> 'PAUSED'`));
  for (const { u, email } of due) {
    await send({
      target: "PIT",
      path: "/api/internal/items",
      key: `pit:university:${u.id}:${u.nextStepOn}`,
      label: `Follow-up with ${u.name}`,
      body: {
        title: `${u.name}: ${u.nextStep ?? "follow up"}`,
        space: s.pit_space,
        description: "Log what happened and the next step in Hire (link below).",
        ...(email ? { ownerEmail: email, dueOn: u.nextStepOn } : {}),
        tags: ["hire", "university"],
        sourceUrl: `${origin}/universities/${u.id}`,
      },
    });
    todos++;
  }
  // Cohort (opportunity) next steps due: one to-do per step and date, to the cohort's owner.
  const opps = await db
    .select({ c: cohorts, uniName: universities.name, email: peopleV.workEmail })
    .from(cohorts)
    .innerJoin(universities, eq(universities.id, cohorts.universityId))
    .leftJoin(peopleV, eq(peopleV.id, cohorts.ownerId))
    .where(and(sql`${cohorts.nextStepOn} <= ${todayIST()}`, inArray(cohorts.stage, OPEN_COHORT)));
  for (const { c, uniName, email } of opps) {
    await send({
      target: "PIT",
      path: "/api/internal/items",
      key: `pit:cohort:${c.id}:${c.nextStepOn}`,
      label: `Follow-up on ${c.name} at ${uniName}`,
      body: {
        title: `${uniName}, ${c.name}: ${c.nextStep ?? "follow up"}`,
        space: s.pit_space,
        description: `Cohort target ${c.target}. Log what happened and move the stage in Hire (link below).`,
        ...(email ? { ownerEmail: email, dueOn: c.nextStepOn } : {}),
        tags: ["hire", "cohort"],
        sourceUrl: `${origin}/cohorts/${c.id}`,
      },
    });
    todos++;
  }
  return { retried, handOvers, todos };
}
