import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, PartyPopper } from "lucide-react";
import { requireUser } from "@/lib/session";
import { todayIST } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { rupees } from "@/lib/rules";
import { INTERVIEW_KINDS, STAGES } from "@/lib/values";
import { ago, day, PlanSummary, when } from "@/components/hire";
import { Empty, Flag, Panel, Row, Rows, TextLink } from "@/components/kit";
import { Badge, buttonClass, PageHeader } from "@/components/ui";
import { today } from "@/server/today";

export const metadata: Metadata = { title: "Today" };

const GREETING = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

export default async function TodayPage() {
  const user = await requireUser();
  const t = await today(user);
  const first = user.name.split(" ")[0];
  const urgent = t.lateFeedback.length + t.toApprove.length + t.referralsLate.length;
  const lede = urgent ? (
    <>
      {[
        t.lateFeedback.length ? <Flag key="f" tone="bad">{t.lateFeedback.length} scorecard{t.lateFeedback.length === 1 ? "" : "s"} overdue</Flag> : null,
        t.toApprove.length ? <Flag key="o" tone="bad">{t.toApprove.length} offer{t.toApprove.length === 1 ? "" : "s"} to approve</Flag> : null,
        t.referralsLate.length ? <Flag key="r" tone="warn">{t.referralsLate.length} referral{t.referralsLate.length === 1 ? "" : "s"} waiting too long</Flag> : null,
      ]
        .filter(Boolean)
        .flatMap((x, i, a) => (i < a.length - 1 ? [x, i === a.length - 2 ? " and " : ", "] : [x]))}
      . Those first.
    </>
  ) : t.upcoming.length ? (
    <>
      <b>{t.upcoming.length}</b> interview{t.upcoming.length === 1 ? "" : "s"} coming up. Nothing overdue.
    </>
  ) : (
    "Nothing overdue. A good day to call a campus or clear the stuck list."
  );
  const nothing = !t.upcoming.length && !t.owed.length && !t.stuck.length && !t.toApprove.length && !t.toSend.length && !t.waitingAnswer.length && !t.referralsLate.length && !t.campus.drives.length && !t.campus.followUps.length && !t.handOver.length;

  return (
    <>
      <PageHeader eyebrow={GREETING.format(new Date())} title={`Hi ${first}`} description={lede} />
      {t.plan && t.plan.plan.target ? (
        <Link href={`/cohorts?cycle=${encodeURIComponent(t.plan.cycle)}`} className="lift mb-10 block rounded-[14px] border border-line bg-surface p-5">
          <p className="mb-2 text-[12.5px] font-medium text-ink-2">
            Hiring plan · {t.plan.cycle} · {t.plan.open} open cohort{t.plan.open === 1 ? "" : "s"}
          </p>
          <PlanSummary plan={t.plan.plan} />
        </Link>
      ) : null}
      {nothing ? (
        <Empty icon={<PartyPopper size={18} />} action={can(user, "roles.edit") ? <Link href="/roles/new" className={buttonClass("primary", undefined, "sm")}>Open a role</Link> : null}>
          You&apos;re all caught up.
        </Empty>
      ) : (
        <div className="grid gap-10 lg:grid-cols-2">
          {t.owed.length ? (
            <Panel title="Scorecards you owe" tone="bad" count={t.owed.length} action={<TextLink href="/interviews">All</TextLink>}>
              <Rows>
                {t.owed.map((r) => (
                  <Row
                    key={r.i.id}
                    href={`/interviews/${r.i.id}`}
                    title={`${r.c.fullName}: ${r.i.name}`}
                    why={`${r.r.code} · ${r.i.scheduledAt ? `held ${ago(r.i.scheduledAt)}` : "assignment in"}`}
                    trailing={t.lateFeedback.some((l) => l.i.id === r.i.id) ? <Badge tone="bad">Late</Badge> : null}
                  />
                ))}
              </Rows>
            </Panel>
          ) : null}
          {t.upcoming.length ? (
            <Panel title="Your interviews" count={t.upcoming.length} action={<TextLink href="/interviews">All</TextLink>}>
              <Rows>
                {t.upcoming.slice(0, 8).map((r) => (
                  <Row
                    key={r.i.id}
                    href={`/interviews/${r.i.id}`}
                    lead={<CalendarClock size={16} aria-hidden className="shrink-0 text-muted" />}
                    title={`${r.c.fullName}: ${r.i.name}`}
                    why={`${INTERVIEW_KINDS[r.i.kind]} · ${r.r.title}`}
                    meta={when(r.i.scheduledAt)}
                  />
                ))}
              </Rows>
            </Panel>
          ) : null}
          {t.toApprove.length ? (
            <Panel title="Offers to approve" tone="bad" count={t.toApprove.length} action={<TextLink href="/offers">Offers</TextLink>}>
              <Rows>
                {t.toApprove.map(({ o, c, r, a }) => (
                  <Row key={o.id} href={`/applications/${a.id}`} title={`${c.fullName} · ${r.title}`} why={o.approvalReasons[0] ?? ""} meta={`${rupees(o.monthlyPay)}/mo`} />
                ))}
              </Rows>
            </Panel>
          ) : null}
          {t.toSend.length || t.waitingAnswer.length || t.handOver.length ? (
            <Panel title="Offers in flight" count={t.toSend.length + t.waitingAnswer.length + t.handOver.length} action={<TextLink href="/offers">Offers</TextLink>}>
              <Rows>
                {t.toSend.map(({ o, c, a }) => (
                  <Row key={o.id} href={`/applications/${a.id}`} title={c.fullName} why="Approved: send the offer" meta={<Flag tone="warn">to send</Flag>} />
                ))}
                {t.waitingAnswer.map(({ o, c, a }) => (
                  <Row key={o.id} href={`/applications/${a.id}`} title={c.fullName} why={`Sent ${ago(o.sentAt)}: waiting for their answer`} meta={`joins ${day(o.joiningDate)}`} />
                ))}
                {t.handOver.map(({ o, c, a }) => (
                  <Row key={o.id} href={`/applications/${a.id}`} title={c.fullName} why="Accepted: waiting for AntBox People to add them" meta={<Flag tone="warn">retrying</Flag>} />
                ))}
              </Rows>
            </Panel>
          ) : null}
          {t.referralsLate.length ? (
            <Panel title="Referrals waiting too long" tone="warn" count={t.referralsLate.length} action={<TextLink href="/referrals">Inbox</TextLink>}>
              <Rows>
                {t.referralsLate.slice(0, 6).map((r) => (
                  <Row key={r.referralId} href="/referrals" title={r.candidateName} why={`From ${r.referrerName ?? "an employee"}${r.role ? ` for ${r.role.code}` : ""}`} meta={ago(r.createdAt)} />
                ))}
              </Rows>
            </Panel>
          ) : null}
          {t.stuck.length ? (
            <Panel title="Stuck" description="In one stage longer than they should be. Move them on or close them." count={t.stuck.length}>
              <Rows>
                {t.stuck.slice(0, 10).map(({ a, name, roleCode }) => (
                  <Row key={a.id} href={`/applications/${a.id}`} title={name} why={`${roleCode} · ${STAGES[a.stage]}`} meta={<Flag tone="warn">{ago(a.stageChangedAt).replace(" ago", "")}</Flag>} />
                ))}
              </Rows>
            </Panel>
          ) : null}
          {t.campus.followUps.length || t.campus.drives.length ? (
            <Panel title="Campus" count={t.campus.followUps.length + t.campus.drives.length} action={<TextLink href="/universities">Universities</TextLink>}>
              <Rows>
                {t.campus.drives.map(({ c, uniName }) => (
                  <Row key={c.id} href={`/cohorts/${c.id}`} title={`${c.name} at ${uniName}`} why={`Campus drive · target ${c.target}`} meta={day(c.driveOn)} />
                ))}
                {t.campus.followUps.map((f) => (
                  <Row key={f.key} href={f.href} title={f.title} why={f.step ?? "Follow up"} meta={<Flag tone={f.on <= todayIST() ? "bad" : "neutral"}>{day(f.on)}</Flag>} />
                ))}
              </Rows>
            </Panel>
          ) : null}
          {t.erase.length ? (
            <Panel title="Past their retention date" description="Not hired, and kept as long as the setting allows. Erase them (DPDP)." count={t.erase.length}>
              <Rows>
                {t.erase.slice(0, 6).map((c) => (
                  <Row key={c.id} href={`/candidates/${c.id}`} title={c.name} why={c.code} meta={day(c.retainUntil)} />
                ))}
              </Rows>
            </Panel>
          ) : null}
        </div>
      )}
    </>
  );
}
