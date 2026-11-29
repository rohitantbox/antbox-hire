import type { Metadata } from "next";
import Link from "next/link";
import { Target } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { todayIST } from "@/lib/dates";
import { cohortPlan } from "@/lib/rules";
import { COHORT_FLOW, COHORT_LOST_REASONS, COHORT_STAGES, DRIVE_MODES } from "@/lib/values";
import { CohortStageBadge, day, PlanBar, PlanSummary } from "@/components/hire";
import { DataTable, Dot, Empty, td, th } from "@/components/kit";
import { cn, PageHeader } from "@/components/ui";
import { LinkTabs } from "@/components/tab-nav";
import { cycles, listCohorts, planOf } from "@/server/cohorts";

export const metadata: Metadata = { title: "Cohorts" };

export default async function CohortsPage({ searchParams }: PageProps<"/cohorts">) {
  const user = await requireCapability("universities.view");
  const sp = await searchParams;
  const all = await cycles();
  const cycle = typeof sp.cycle === "string" ? (sp.cycle === "*" ? null : sp.cycle) : (all[0] ?? null);
  const view = sp.view === "table" ? "table" : "board";
  const list = await listCohorts(user, { cycle });
  const plan = planOf(list);
  const today = todayIST();
  const href = (p: { cycle?: string | null; view?: string }) => {
    const q = new URLSearchParams();
    const c = p.cycle === undefined ? cycle : p.cycle;
    q.set("cycle", c ?? "*");
    if ((p.view ?? view) === "table") q.set("view", "table");
    return `/cohorts?${q.toString()}`;
  };
  const lost = list.filter((c) => c.stage === "LOST");

  return (
    <>
      <PageHeader
        title="Cohorts"
        description={
          list.length ? (
            <>
              {cycle ? <b>{cycle}</b> : "All cycles"}: hiring for <b>{plan.target}</b> from campuses, <b>{plan.committed}</b> committed, <b>{plan.hired}</b> hired.{" "}
              {plan.gap ? <>{plan.gap} still to hire.</> : null}
            </>
          ) : (
            "Cohorts are the hiring intakes you're working on with each university. Add them from a university's page."
          )
        }
        tabs={
          <div className="flex flex-wrap gap-x-6">
            <LinkTabs tabs={[...all.map((c) => ({ href: href({ cycle: c }), label: c, active: c === cycle })), { href: href({ cycle: null }), label: "All cycles", active: cycle === null }]} />
            <LinkTabs tabs={[{ href: href({ view: "board" }), label: "Pipeline", active: view === "board" }, { href: href({ view: "table" }), label: "Table", active: view === "table" }]} />
          </div>
        }
      />
      {!list.length ? (
        <Empty icon={<Target size={18} />} action={<Link href="/universities" className="text-[13px] text-brand">Go to universities</Link>}>
          No cohorts in this cycle yet.
        </Empty>
      ) : (
        <>
          <section className="mb-8 rounded-[14px] border border-line bg-surface p-5">
            <PlanSummary plan={plan} />
            <p className="mt-2 text-[12px] text-muted">Green is hired, purple is committed by the campus, the pale bar is the rest of the target. The tick is the forecast: open targets × their probability, plus hires made.</p>
          </section>
          {view === "board" ? (
            <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
              <div className="grid min-w-[960px] grid-cols-6 gap-2.5">
                {COHORT_FLOW.map((stage) => {
                  const cards = list.filter((c) => c.stage === stage);
                  const p = cohortPlan(cards.map((c) => ({ stage: c.stage, target: c.target, probability: c.probability, hired: c.funnel.hired })));
                  return (
                    <section key={stage} className="rounded-[16px] bg-surface-2/50 p-2">
                      <h2 className="px-1.5 pt-1 pb-2">
                        <span className="flex items-center justify-between text-[12.5px] font-semibold text-ink-2">
                          <span className="flex items-center gap-2">
                            <Dot tone={stage === "WON" ? "ok" : stage === "COMMITTED" || stage === "DRIVE" ? "brand" : stage === "PROPOSAL" ? "warn" : "neutral"} />
                            {COHORT_STAGES[stage]}
                          </span>
                          <span className="font-normal text-muted">{cards.length || ""}</span>
                        </span>
                        {cards.length ? (
                          <span className="block text-[11.5px] text-muted tabular-nums">
                            {p.target} target{stage !== "WON" ? ` · ${p.weighted} forecast` : ` · ${p.hired} hired`}
                          </span>
                        ) : null}
                      </h2>
                      <ul className="space-y-2">
                        {cards.map((c) => {
                          const late = c.nextStepOn && c.nextStepOn <= today;
                          return (
                            <li key={c.id}>
                              <Link href={`/cohorts/${c.id}`} className="lift block rounded-[12px] border border-line bg-surface p-3">
                                <span className="block text-[13.5px] leading-snug font-medium text-ink">{c.name}</span>
                                <span className="mt-0.5 block truncate text-[11.5px] text-muted">{c.universityName}</span>
                                <span className="mt-2 flex items-baseline justify-between text-[12px] tabular-nums">
                                  <span>
                                    <b className="text-ink">{c.funnel.hired}</b>
                                    <span className="text-muted">/{c.target} hired</span>
                                  </span>
                                  <span className="text-muted">{c.probability}%</span>
                                </span>
                                <PlanBar className="mt-1.5 h-1.5" plan={{ ...cohortPlan([{ stage: c.stage, target: c.target, probability: c.probability, hired: c.funnel.hired }]), weighted: 0 }} />
                                {c.nextStep ? <span className={cn("mt-1.5 block truncate text-[11.5px]", late ? "font-medium text-bad" : "text-ink-2")}>{c.nextStep}{c.nextStepOn ? ` · ${day(c.nextStepOn).replace(/ \d{4}$/, "")}` : ""}</span> : c.driveOn ? <span className="mt-1.5 block text-[11.5px] text-ink-2">Drive {day(c.driveOn).replace(/ \d{4}$/, "")}</span> : null}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
              </div>
              {lost.length ? (
                <p className="mt-3 text-[12.5px] text-muted">
                  Lost: {lost.map((c) => `${c.name} at ${c.universityName} (${COHORT_LOST_REASONS[(c.lostReason ?? "OTHER") as keyof typeof COHORT_LOST_REASONS] ?? c.lostReason})`).join("; ")}
                </p>
              ) : null}
            </div>
          ) : (
            <DataTable minWidth={1000}>
              <thead>
                <tr>
                  <th className={th}>Cohort</th>
                  <th className={th}>Stage</th>
                  <th className={th}>Target</th>
                  <th className={th}>Prob.</th>
                  <th className={th}>Candidates</th>
                  <th className={th}>Interviewed</th>
                  <th className={th}>Offered</th>
                  <th className={th}>Hired</th>
                  <th className={th}>Drive</th>
                  <th className={th}>Join by</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-2/60">
                    <td className={td}>
                      <Link href={`/cohorts/${c.id}`} className="font-medium hover:text-brand">
                        {c.name}
                      </Link>
                      <span className="block text-[12px] text-muted">
                        {c.code} · {c.universityName} · {DRIVE_MODES[c.mode]}
                        {c.roleCode ? ` · ${c.roleCode}` : ""}
                      </span>
                    </td>
                    <td className={td}>
                      <CohortStageBadge stage={c.stage} />
                    </td>
                    <td className={cn(td, "font-medium text-ink")}>{c.target}</td>
                    <td className={td}>{c.probability}%</td>
                    <td className={td}>{c.funnel.candidates}</td>
                    <td className={td}>{c.funnel.interviewed}</td>
                    <td className={td}>{c.funnel.offered}</td>
                    <td className={cn(td, c.funnel.hired && "font-semibold text-ok")}>{c.funnel.hired}</td>
                    <td className={td}>{day(c.driveOn)}</td>
                    <td className={td}>{day(c.joinBy)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </>
      )}
    </>
  );
}
