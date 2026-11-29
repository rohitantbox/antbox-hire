import type { Metadata } from "next";
import { CalendarClock } from "lucide-react";
import { requireUser } from "@/lib/session";
import { nowMs } from "@/lib/dates";
import { INTERVIEW_KINDS, isOpenStage } from "@/lib/values";
import { day, when } from "@/components/hire";
import { Empty, Flag, Panel, Row, Rows } from "@/components/kit";
import { Badge, PageHeader } from "@/components/ui";
import { myInterviews } from "@/server/pipeline";

export const metadata: Metadata = { title: "My interviews" };

export default async function InterviewsPage() {
  const user = await requireUser();
  const rows = await myInterviews(user, { include: "all" });
  const now = nowMs();
  const owed = rows.filter((r) => !r.given && isOpenStage(r.a.stage) && (r.i.status === "DONE" || (r.i.scheduledAt && r.i.scheduledAt.getTime() < now) || (r.i.kind === "ASSIGNMENT" && r.i.submittedAt)));
  const owedIds = new Set(owed.map((r) => r.i.id));
  const upcoming = rows.filter((r) => !owedIds.has(r.i.id) && r.i.status === "SCHEDULED" && isOpenStage(r.a.stage) && (!r.i.scheduledAt || r.i.scheduledAt.getTime() >= now));
  const past = rows.filter((r) => !owedIds.has(r.i.id) && !upcoming.includes(r)).reverse().slice(0, 30);
  const sub = (r: (typeof rows)[number]) => `${INTERVIEW_KINDS[r.i.kind]} · ${r.r.title} (${r.r.code})`;
  return (
    <>
      <PageHeader
        title="My interviews"
        description={
          owed.length ? (
            <>
              You owe <Flag tone="bad">{owed.length} scorecard{owed.length === 1 ? "" : "s"}</Flag>. Decisions wait for them.
            </>
          ) : upcoming.length ? (
            <>
              <b>{upcoming.length}</b> coming up. Score each one straight after, while it&apos;s fresh.
            </>
          ) : (
            "Nothing on your plate."
          )
        }
      />
      <div className="space-y-10">
        {owed.length ? (
          <Panel title="Scorecards you owe" tone="bad" count={owed.length}>
            <Rows>
              {owed.map((r) => (
                <Row key={r.i.id} href={`/interviews/${r.i.id}`} title={`${r.c.fullName}: ${r.i.name}`} why={sub(r)} meta={r.i.scheduledAt ? when(r.i.scheduledAt) : r.i.submittedAt ? "submitted" : ""} trailing={<Badge tone="bad">Score now</Badge>} />
              ))}
            </Rows>
          </Panel>
        ) : null}
        <Panel title="Coming up" count={upcoming.length}>
          {upcoming.length ? (
            <Rows>
              {upcoming.map((r) => (
                <Row
                  key={r.i.id}
                  href={`/interviews/${r.i.id}`}
                  title={`${r.c.fullName}: ${r.i.name}`}
                  why={sub(r)}
                  meta={r.i.kind === "ASSIGNMENT" ? (r.i.dueOn ? `due ${day(r.i.dueOn)}` : "") : when(r.i.scheduledAt)}
                  hover={r.i.meetingUrl ? <a href={r.i.meetingUrl} target="_blank" rel="noreferrer" className="text-[12.5px] text-brand">Join</a> : null}
                />
              ))}
            </Rows>
          ) : (
            <Empty icon={<CalendarClock size={18} />}>No interviews scheduled for you.</Empty>
          )}
        </Panel>
        {past.length ? (
          <Panel title="Done">
            <Rows>
              {past.map((r) => (
                <Row key={r.i.id} href={`/interviews/${r.i.id}`} muted title={`${r.c.fullName}: ${r.i.name}`} why={sub(r)} meta={r.given ? "scored" : r.i.status === "NO_SHOW" ? "no show" : r.i.status === "CANCELLED" ? "cancelled" : ""} />
              ))}
            </Rows>
          </Panel>
        ) : null}
      </div>
    </>
  );
}
