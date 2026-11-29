import type { Metadata } from "next";
import Link from "next/link";
import { GraduationCap, Plus } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import { pct } from "@/lib/rules";
import { UNIVERSITY_STAGES, type UniversityStage } from "@/lib/values";
import { DialogForm } from "@/components/dialog-form";
import { day } from "@/components/hire";
import { DataTable, Empty, td, th } from "@/components/kit";
import { cn, PageHeader } from "@/components/ui";
import { LinkTabs } from "@/components/tab-nav";
import { listActivePeople, namesOf } from "@/server/people";
import { listUniversities } from "@/server/universities";
import { createUniversityAction } from "./actions";
import { UniversityFields } from "./fields";

export const metadata: Metadata = { title: "Universities" };
const BOARD: UniversityStage[] = ["INTRO", "PITCH", "MOU_DRAFT", "SIGNED", "ACTIVE"];

export default async function UniversitiesPage({ searchParams }: PageProps<"/universities">) {
  const user = await requireCapability("universities.view");
  const sp = await searchParams;
  const view = sp.view === "table" ? "table" : "board";
  const [rows, people] = await Promise.all([listUniversities(user), can(user, "universities.edit") ? listActivePeople() : Promise.resolve([])]);
  const owners = await namesOf(rows.map((r) => r.ownerId));
  const today = todayIST();
  const partners = rows.filter((r) => r.stage === "SIGNED" || r.stage === "ACTIVE").length;
  const due = rows.filter((r) => r.nextStepOn && r.nextStepOn <= today && r.stage !== "PAUSED").length;
  const hired = rows.reduce((t, r) => t + r.funnel.hired, 0);

  return (
    <>
      <PageHeader
        title="Universities"
        description={
          <>
            <b>{partners}</b> partner campus{partners === 1 ? "" : "es"}, <b>{rows.length - partners}</b> in the works · <b>{hired}</b> hired from campuses
            {due ? (
              <>
                {" "}
                · <span className="font-medium text-bad">{due} follow-up{due === 1 ? "" : "s"} due</span>
              </>
            ) : null}
          </>
        }
        actions={
          can(user, "universities.edit") ? (
            <DialogForm label="Add university" variant="primary" icon={<Plus size={14} aria-hidden />} title="Add a university" action={createUniversityAction} submitLabel="Add" defaultOpen={sp.new === "1"}>
              <UniversityFields people={people} />
            </DialogForm>
          ) : null
        }
        tabs={
          <LinkTabs
            tabs={[
              { href: "/universities", label: "Board", active: view === "board" },
              { href: "/universities?view=table", label: "Yield", active: view === "table" },
            ]}
          />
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
                <section key={stage} className="rounded-[14px] bg-surface-2/60 p-2">
                  <h2 className="flex items-center justify-between px-1.5 pt-1 pb-2 text-[12.5px] font-semibold text-ink-2">
                    {UNIVERSITY_STAGES[stage]}
                    <span className="font-normal text-muted">{cards.length || ""}</span>
                  </h2>
                  <ul className="space-y-2">
                    {cards.map((u) => {
                      const late = u.nextStepOn && u.nextStepOn <= today;
                      return (
                        <li key={u.id}>
                          <Link href={`/universities/${u.id}`} className="lift block rounded-[11px] border border-line bg-surface p-2.5">
                            <span className="block text-[13.5px] leading-snug font-medium text-ink">{u.name}</span>
                            <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                              {[u.city, u.tier ? `Tier ${u.tier}` : null, (u.ownerId && owners.get(u.ownerId)) || null].filter(Boolean).join(" · ")}
                            </span>
                            {u.nextStep ? <span className={cn("mt-1.5 block truncate text-[11.5px]", late ? "font-medium text-bad" : "text-ink-2")}>{u.nextStep}{u.nextStepOn ? ` · ${day(u.nextStepOn).replace(/ \d{4}$/, "")}` : ""}</span> : null}
                            {u.funnel.candidates ? (
                              <span className="mt-1 block text-[11.5px] text-muted">
                                {u.funnel.candidates} candidates · {u.funnel.hired} hired
                              </span>
                            ) : null}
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
        <DataTable minWidth={820}>
          <thead>
            <tr>
              <th className={th}>University</th>
              <th className={th}>Stage</th>
              <th className={th}>Pool</th>
              <th className={th}>Candidates</th>
              <th className={th}>Screened</th>
              <th className={th}>Interviewed</th>
              <th className={th}>Offered</th>
              <th className={th}>Hired</th>
              <th className={th}>Hire rate</th>
              <th className={th}>Next drive</th>
            </tr>
          </thead>
          <tbody>
            {[...rows]
              .sort((a, b) => b.funnel.hired - a.funnel.hired || b.funnel.candidates - a.funnel.candidates)
              .map((u) => (
                <tr key={u.id} className="hover:bg-surface-2/60">
                  <td className={td}>
                    <Link href={`/universities/${u.id}`} className="font-medium hover:text-brand">
                      {u.name}
                    </Link>
                    <span className="block text-[12px] text-muted">{u.city}</span>
                  </td>
                  <td className={td}>{UNIVERSITY_STAGES[u.stage]}</td>
                  <td className={td}>{u.studentPool ?? "-"}</td>
                  <td className={td}>{u.funnel.candidates}</td>
                  <td className={td}>{u.funnel.screened}</td>
                  <td className={td}>{u.funnel.interviewed}</td>
                  <td className={td}>{u.funnel.offered}</td>
                  <td className={cn(td, u.funnel.hired && "font-semibold text-ok")}>{u.funnel.hired}</td>
                  <td className={td}>{pct(u.funnel.hired, u.funnel.candidates) ?? "-"}{pct(u.funnel.hired, u.funnel.candidates) !== null ? "%" : ""}</td>
                  <td className={td}>{u.nextDrive ? day(u.nextDrive) : "-"}</td>
                </tr>
              ))}
          </tbody>
        </DataTable>
      )}
    </>
  );
}
