import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap, Plus } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import { UNIVERSITY_STAGES, type UniversityStage } from "@/lib/values";
import { DialogForm } from "@/components/dialog-form";
import { day, UniStageBadge } from "@/components/hire";
import { DataTable, Dot, Empty, Num, td, th } from "@/components/kit";
import { buttonClass, cn, PageHeader } from "@/components/ui";
import { LinkTabs } from "@/components/tab-nav";
import { listActivePeople, namesOf } from "@/server/people";
import { listUniversities } from "@/server/universities";
import { cycles, planOf } from "@/server/cohorts";
import { createUniversityAction } from "./actions";
import { UniversityFields } from "./fields";

export const metadata: Metadata = { title: "Universities" };
const BOARD: UniversityStage[] = ["INTRO", "PITCH", "MOU_DRAFT", "SIGNED", "ACTIVE"];

export default async function UniversitiesPage({ searchParams }: PageProps<"/universities">) {
  const user = await requireCapability("universities.view");
  const sp = await searchParams;
  const view = sp.view === "board" ? "board" : "accounts";
  const all = await cycles();
  const cycle = typeof sp.cycle === "string" ? (sp.cycle === "*" ? null : sp.cycle) : (all[0] ?? null);
  const [rows, people] = await Promise.all([listUniversities(user, cycle), can(user, "universities.edit") ? listActivePeople() : Promise.resolve([])]);
  const owners = await namesOf(rows.map((r) => r.ownerId));
  const today = todayIST();
  const partners = rows.filter((r) => r.stage === "SIGNED" || r.stage === "ACTIVE").length;
  const due = rows.filter((r) => r.nextStepOn && r.nextStepOn <= today && r.stage !== "PAUSED").length;
  const plan = planOf(rows.flatMap((r) => r.cohorts));
  const href = (p: { cycle?: string | null; view?: string }) => {
    const q = new URLSearchParams();
    const c = p.cycle === undefined ? cycle : p.cycle;
    q.set("cycle", c ?? "*");
    if ((p.view ?? view) === "board") q.set("view", "board");
    return `/universities?${q.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Universities"
        description={
          <>
            <b>{rows.length}</b> accounts, <b>{partners}</b> partner{partners === 1 ? "" : "s"}. {cycle ?? "All cycles"}: hiring for <b>{plan.target}</b> from campuses, <b>{plan.committed}</b> committed, <b>{plan.hired}</b> hired
            {due ? (
              <>
                {" "}
                · <span className="font-medium text-bad">{due} follow-up{due === 1 ? "" : "s"} due</span>
              </>
            ) : null}
            .
          </>
        }
        actions={
          <>
            <Link href={`/cohorts?cycle=${encodeURIComponent(cycle ?? "*")}`} className={buttonClass("secondary", undefined, "sm")}>
              Cohort pipeline
            </Link>
            {can(user, "universities.edit") ? (
              <DialogForm label="Add university" variant="primary" icon={<Plus size={14} aria-hidden />} title="Add a university" action={createUniversityAction} submitLabel="Add" defaultOpen={sp.new === "1"}>
                <UniversityFields people={people} />
              </DialogForm>
            ) : null}
          </>
        }
        tabs={
          <div className="flex flex-wrap gap-x-6">
            <LinkTabs tabs={[{ href: href({ view: "accounts" }), label: "Accounts", active: view === "accounts" }, { href: href({ view: "board" }), label: "Relationship board", active: view === "board" }]} />
            <LinkTabs tabs={[...all.map((c) => ({ href: href({ cycle: c }), label: c, active: c === cycle })), { href: href({ cycle: null }), label: "All cycles", active: cycle === null }]} />
          </div>
        }
      />
      {!rows.length ? (
        <Empty icon={<GraduationCap size={18} />}>No universities yet. Add the campuses you&apos;re talking to.</Empty>
      ) : view === "board" ? (
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <div className="grid min-w-[980px] grid-cols-5 gap-3">
            {BOARD.map((stage) => {
              const cards = rows.filter((r) => r.stage === stage);
              return (
                <section key={stage} className="rounded-[16px] bg-surface-2/50 p-2">
                  <h2 className="flex items-center justify-between px-1.5 pt-1 pb-2 text-[12.5px] font-semibold text-ink-2">
                    <span className="flex items-center gap-2">
                      <Dot tone={stage === "ACTIVE" || stage === "SIGNED" ? "ok" : stage === "MOU_DRAFT" ? "warn" : "brand"} />
                      {UNIVERSITY_STAGES[stage]}
                    </span>
                    <span className="font-normal text-muted">{cards.length || ""}</span>
                  </h2>
                  <ul className="space-y-2">
                    {cards.map((u) => {
                      const late = u.nextStepOn && u.nextStepOn <= today;
                      return (
                        <li key={u.id}>
                          <Link href={`/universities/${u.id}`} className="lift block rounded-[12px] border border-line bg-surface p-3">
                            <span className="block text-[13.5px] leading-snug font-medium text-ink">{u.name}</span>
                            <span className="mt-0.5 block truncate text-[11.5px] text-muted">{[u.city, u.tier ? `Tier ${u.tier}` : null, (u.ownerId && owners.get(u.ownerId)) || null].filter(Boolean).join(" · ")}</span>
                            {u.nextStep ? <span className={cn("mt-1.5 block truncate text-[11.5px]", late ? "font-medium text-bad" : "text-ink-2")}>{u.nextStep}{u.nextStepOn ? ` · ${day(u.nextStepOn).replace(/ \d{4}$/, "")}` : ""}</span> : null}
                            {u.plan.target ? <span className="mt-1 block text-[11.5px] text-muted">{u.openCohorts} open cohort{u.openCohorts === 1 ? "" : "s"} · {u.plan.hired}/{u.plan.target} hired</span> : null}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
          {rows.some((r) => r.stage === "PAUSED") ? <p className="mt-3 text-[12.5px] text-muted">Paused: {rows.filter((r) => r.stage === "PAUSED").map((r) => r.name).join(", ")}</p> : null}
        </div>
      ) : (
        <DataTable minWidth={980}>
          <thead>
            <tr>
              <th className={th}>Account</th>
              <th className={th}>Relationship</th>
              <th className={th}>Open cohorts</th>
              <th className={th}>Target</th>
              <th className={th}>Committed</th>
              <th className={th}>Forecast</th>
              <th className={th}>Hired</th>
              <th className={th}>All-time hires</th>
              <th className={th}>Next step</th>
            </tr>
          </thead>
          <tbody>
            {[...rows]
              .sort((a, b) => b.plan.target - a.plan.target || b.funnel.hired - a.funnel.hired || a.name.localeCompare(b.name))
              .map((u) => {
                const late = u.nextStepOn && u.nextStepOn <= today;
                return (
                  <tr key={u.id} className="hover:bg-surface-2/60">
                    <td className={td}>
                      <Link href={`/universities/${u.id}`} className="block min-w-[220px] font-medium hover:text-brand">
                        {u.name}
                      </Link>
                      <span className="block text-[12px] text-muted">{[u.city, u.tier ? `Tier ${u.tier}` : null, (u.ownerId && owners.get(u.ownerId)) || null].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={td}>
                      <UniStageBadge stage={u.stage} />
                    </td>
                    <Num value={u.openCohorts} />
                    <td className={cn(td, "font-medium text-ink")}>{u.plan.target || <span className="text-line-strong">0</span>}</td>
                    <Num value={u.plan.committed} />
                    <Num value={u.plan.weighted} />
                    <Num value={u.plan.hired} tone={u.plan.hired ? "ok" : undefined} />
                    <Num value={u.funnel.hired} />
                    <td className={cn(td, "max-w-[220px] truncate text-left", late ? "font-medium text-bad" : "")}>{u.nextStep ? `${u.nextStep}${u.nextStepOn ? ` · ${day(u.nextStepOn).replace(/ \d{4}$/, "")}` : ""}` : "-"}</td>
                  </tr>
                );
              })}
          </tbody>
        </DataTable>
      )}
    </>
  );
}
