import type { Metadata } from "next";
import Link from "next/link";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { rupees } from "@/lib/rules";
import { CANDIDATE_SOURCES, STAGES } from "@/lib/values";
import { day } from "@/components/hire";
import { DataTable, Empty, Num, Panel, td, th } from "@/components/kit";
import { cn, PageHeader, Stat } from "@/components/ui";
import { LinkTabs } from "@/components/tab-nav";
import { insights, planVsPipeline } from "@/server/insights";

export const metadata: Metadata = { title: "Numbers" };
const RANGES = [30, 90, 180, 365];

export default async function InsightsPage({ searchParams }: PageProps<"/insights">) {
  const user = await requireCapability("insights.view");
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.days)) ? Number(sp.days) : 90;
  const kind = sp.kind === "INTERN" || sp.kind === "INTERNAL" ? sp.kind : "ALL";
  const [n, plan] = await Promise.all([insights(user, { days, kind }), planVsPipeline(user)]);
  const href = (p: { days?: number; kind?: string }) => {
    const q = new URLSearchParams();
    const d = p.days ?? days;
    const k = p.kind ?? kind;
    if (d !== 90) q.set("days", String(d));
    if (k !== "ALL") q.set("kind", k);
    const s = q.toString();
    return s ? `/insights?${s}` : "/insights";
  };
  const pctText = (v: number | null) => (v === null ? "-" : `${v}%`);
  const maxFunnel = Math.max(1, ...(n?.funnel.map((f) => f.n) ?? [1]));

  return (
    <>
      <PageHeader
        title="Hiring numbers"
        description={n ? <>From <b>{n.total}</b> applications started in the last {days} days{kind !== "ALL" ? ` (${kind === "INTERN" ? "intern intakes" : "internal hires"})` : ""}.</> : "Nothing to count yet."}
        tabs={
          <div className="flex flex-wrap gap-x-6">
            <LinkTabs tabs={RANGES.map((d) => ({ href: href({ days: d }), label: `${d} days`, active: d === days }))} />
            <LinkTabs tabs={[{ href: href({ kind: "ALL" }), label: "All roles", active: kind === "ALL" }, { href: href({ kind: "INTERN" }), label: "Interns", active: kind === "INTERN" }, { href: href({ kind: "INTERNAL" }), label: "Internal", active: kind === "INTERNAL" }]} />
          </div>
        }
      />
      {!n || !n.total ? (
        <Empty>No applications in this window.</Empty>
      ) : (
        <div className="space-y-12">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Hired" value={n.hiredCount} note={`of ${n.total} applications`} />
            <Stat label="Days to hire" value={n.daysToHire ?? "-"} note="Median, application to accepted" />
            <Stat label="Offer acceptance" value={pctText(n.offerStats.acceptance)} note={`${n.offerStats.accepted} accepted, ${n.offerStats.declined} declined`} tone={n.offerStats.acceptance !== null && n.offerStats.acceptance < 70 ? "warn" : undefined} />
            <Stat label="Referral hires" value={n.bySource.find((s) => s.source === "REFERRAL")?.hired ?? 0} note={`${pctText(n.bySource.find((s) => s.source === "REFERRAL")?.rate ?? null)} of referrals hired`} />
          </div>

          <Panel title="Funnel" description="How many reached each stage, and how many made it from the stage before.">
            <ol className="space-y-2 px-4 md:px-5">
              {n.funnel.map((f) => (
                <li key={f.stage} className="grid grid-cols-[96px_1fr_88px] items-center gap-3 text-[13px]">
                  <span className="text-ink-2">{STAGES[f.stage]}</span>
                  <span className="h-6 overflow-hidden rounded-[6px] bg-surface-2">
                    <span className={cn("block h-full rounded-[6px]", f.stage === "HIRED" ? "bg-ok-dot" : "bg-brand/80")} style={{ width: `${Math.max(2, (f.n / maxFunnel) * 100)}%` }} />
                  </span>
                  <span className="text-right tabular-nums">
                    <b>{f.n}</b>
                    {f.fromPrev !== null ? <span className="ml-1.5 text-muted">{f.fromPrev}%</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>

          <div className="grid gap-12 lg:grid-cols-2">
            <Panel title="Where hires come from">
              <DataTable minWidth={420}>
                <thead>
                  <tr>
                    <th className={th}>Source</th>
                    <th className={th}>Applied</th>
                    <th className={th}>Interviewed</th>
                    <th className={th}>Hired</th>
                    <th className={th}>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {n.bySource.map((s) => (
                    <tr key={s.source}>
                      <td className={td}>{CANDIDATE_SOURCES[s.source]}</td>
                      <Num value={s.applications} />
                      <Num value={s.interviewed} />
                      <Num value={s.hired} tone={s.hired ? "ok" : undefined} />
                      <td className={td}>{pctText(s.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </Panel>
            <Panel title="Campuses" action={<Link href="/universities?view=table" className="text-[12.5px] text-brand">All</Link>}>
              {n.byUniversity.length ? (
                <DataTable minWidth={420}>
                  <thead>
                    <tr>
                      <th className={th}>University</th>
                      <th className={th}>Applied</th>
                      <th className={th}>Offered</th>
                      <th className={th}>Hired</th>
                      <th className={th}>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {n.byUniversity.slice(0, 12).map((u) => (
                      <tr key={u.id}>
                        <td className={td}>
                          <Link href={`/universities/${u.id}`} className="hover:text-brand">
                            {u.name}
                          </Link>
                        </td>
                        <Num value={u.applications} />
                        <Num value={u.offered} />
                        <Num value={u.hired} tone={u.hired ? "ok" : undefined} />
                        <td className={td}>{pctText(u.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              ) : (
                <Empty>No campus candidates in this window.</Empty>
              )}
            </Panel>
          </div>

          <div className="grid gap-12 lg:grid-cols-2">
            <Panel title="Days in each stage" description="Median. Long ones are where people wait on us.">
              <ul className="space-y-1.5 px-4 text-[13px] md:px-5">
                {n.timeInStage.map((s) => (
                  <li key={s.stage} className="flex justify-between border-b border-line py-1.5 last:border-0">
                    <span className="text-ink-2">{STAGES[s.stage]}</span>
                    <span className={cn("tabular-nums", (s.days ?? 0) > 7 ? "font-semibold text-bad" : "")}>{s.days ?? "-"}</span>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Why people didn't proceed">
              {n.rejectReasons.length ? (
                <ul className="space-y-1.5 px-4 text-[13px] md:px-5">
                  {n.rejectReasons.map((r) => (
                    <li key={r.reason} className="flex justify-between border-b border-line py-1.5 last:border-0">
                      <span className="text-ink-2">{r.reason}</span>
                      <span className="tabular-nums">{r.n}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No one turned down in this window.</Empty>
              )}
            </Panel>
          </div>

          <div className="grid gap-12 lg:grid-cols-2">
            <Panel title="Interviewers" description="How often each says yes, against the rest of the panel on the same rounds. A big gap is worth a calibration chat.">
              {n.interviewers.length ? (
                <DataTable minWidth={420}>
                  <thead>
                    <tr>
                      <th className={th}>Interviewer</th>
                      <th className={th}>Scorecards</th>
                      <th className={th}>Their yes</th>
                      <th className={th}>Panel yes</th>
                      <th className={th}>Owed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {n.interviewers.map((i) => (
                      <tr key={i.id}>
                        <td className={td}>{i.name}</td>
                        <Num value={i.given} />
                        <td className={cn(td, i.yes !== null && i.panelYes !== null && Math.abs(i.yes - i.panelYes) >= 30 && "font-semibold text-warn")}>{pctText(i.yes)}</td>
                        <td className={td}>{pctText(i.panelYes)}</td>
                        <Num value={i.owed} tone={i.owed ? "bad" : undefined} />
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              ) : (
                <Empty>Shown per interviewer once they&apos;ve given five scorecards.</Empty>
              )}
            </Panel>
            <Panel title="Thank you, referrers" description="No bonus, just credit where it's due.">
              {n.referrers.length ? (
                <ul className="space-y-1.5 px-4 text-[13px] md:px-5">
                  {n.referrers.slice(0, 12).map((r) => (
                    <li key={r.id} className="flex justify-between border-b border-line py-1.5 last:border-0">
                      <span>{r.name}</span>
                      <span className="text-muted tabular-nums">
                        {r.referred} referred{r.hired ? <b className="ml-2 text-ok">{r.hired} hired</b> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No referrals in this window.</Empty>
              )}
            </Panel>
          </div>
        </div>
      )}

      {plan && plan.plan.length ? (
        <Panel title="Hiring plan from campus cohorts" className="mt-12" description="Every cohort's target, by hiring cycle and track. Committed = the campus has said yes; forecast = open targets × probability, plus hires made.">
          <DataTable minWidth={760}>
            <thead>
              <tr>
                <th className={th}>Cycle and track</th>
                <th className={th}>Cohorts</th>
                <th className={th}>Target</th>
                <th className={th}>Committed</th>
                <th className={th}>Forecast</th>
                <th className={th}>Hired</th>
                <th className={th}>Still to hire</th>
              </tr>
            </thead>
            <tbody>
              {plan.plan.flatMap((c) => [
                <tr key={c.cycle} className="bg-surface-2/50">
                  <td className={cn(td, "font-semibold")}>
                    <Link href={`/cohorts?cycle=${encodeURIComponent(c.cycle)}`} className="hover:text-brand">
                      {c.cycle}
                    </Link>
                    <span className="block text-[12px] font-normal text-muted">{c.universities} universit{c.universities === 1 ? "y" : "ies"}</span>
                  </td>
                  <Num value={c.cohorts} />
                  <td className={cn(td, "font-semibold text-ink")}>{c.plan.target}</td>
                  <Num value={c.plan.committed} />
                  <Num value={c.plan.weighted} tone={c.plan.weighted < c.plan.target * 0.8 ? "warn" : undefined} />
                  <Num value={c.plan.hired} tone={c.plan.hired ? "ok" : undefined} />
                  <Num value={c.plan.gap} />
                </tr>,
                ...c.tracks.map((t) => (
                  <tr key={`${c.cycle}-${t.track}`}>
                    <td className={cn(td, "pl-9")}>{t.track}</td>
                    <Num value={t.cohorts} />
                    <Num value={t.plan.target} />
                    <Num value={t.plan.committed} />
                    <Num value={t.plan.weighted} />
                    <Num value={t.plan.hired} tone={t.plan.hired ? "ok" : undefined} />
                    <Num value={t.plan.gap} />
                  </tr>
                )),
              ])}
            </tbody>
          </DataTable>
        </Panel>
      ) : null}

      {plan ? (
        <div className="mt-12 grid gap-12 lg:grid-cols-2">
          <Panel title="Budget from Finance" description={plan.connected.finance ? "Hiring lines in the scenario marked as the budget." : "Finance hasn't shared its budget with Hire yet (view hire_budget_v)."}>
            {plan.budget.length ? (
              <DataTable minWidth={420}>
                <thead>
                  <tr>
                    <th className={th}>Line</th>
                    <th className={th}>From</th>
                    {can(user, "offers.view") ? <th className={th}>Each / month</th> : null}
                    <th className={th}>Planned</th>
                    <th className={th}>Hired</th>
                    <th className={th}>Pipeline</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.budget.map((b) => {
                    const hired = b.roles.reduce((t, r) => t + r.hired, 0);
                    const pipe = b.roles.reduce((t, r) => t + r.inPipeline, 0);
                    return (
                      <tr key={b.lineId}>
                        <td className={td}>
                          {b.role}
                          <span className="block text-[12px] text-muted">{b.roles.length ? b.roles.map((r) => r.code).join(", ") : "No role opened"}</span>
                        </td>
                        <td className={td}>{b.startMonth}</td>
                        {can(user, "offers.view") ? <td className={td}>{rupees(b.monthlyCost)}</td> : null}
                        <Num value={b.headcount} />
                        <Num value={hired} tone={hired >= b.headcount ? "ok" : undefined} />
                        <Num value={pipe} tone={!b.roles.length ? "bad" : undefined} />
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            ) : null}
            {plan.unbudgeted.length ? <p className="mt-3 px-4 text-[12.5px] text-warn md:px-5">Internal roles not tied to a budget line: {plan.unbudgeted.map((r) => r.code).join(", ")}.</p> : null}
          </Panel>
          <Panel title="Client demand from Trail" description={plan.connected.trail ? "Open requests and projected demand the bench has to cover." : "Trail hasn't shared its requests with Hire yet (view hire_demand_v)."}>
            {plan.demand.length ? (
              <DataTable minWidth={420}>
                <thead>
                  <tr>
                    <th className={th}>Request</th>
                    <th className={th}>Needed by</th>
                    <th className={th}>Still needed</th>
                    <th className={th}>Covered by</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.demand.map((d) => (
                    <tr key={d.code}>
                      <td className={td}>
                        {d.clientName} · {d.functionName}
                        <span className="block text-[12px] text-muted">
                          {d.code}
                          {d.forecast ? ` · projected${d.confidence ? ` ${d.confidence}%` : ""}` : ""}
                        </span>
                      </td>
                      <td className={td}>{day(d.neededBy)}</td>
                      <Num value={d.stillNeeded} />
                      <td className={cn(td, !d.roles.length && "text-bad")}>{d.roles.length ? d.roles.map((r) => `${r.code} (${r.inPipeline + r.hired})`).join(", ") : "Nothing yet"}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            ) : null}
          </Panel>
        </div>
      ) : null}
    </>
  );
}
