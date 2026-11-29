import type { Metadata } from "next";
import Link from "next/link";
import { Briefcase, Plus } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { EMPLOYMENT_TYPES, FLOW, ROLE_KINDS, STAGES } from "@/lib/values";
import { ago, day, RoleStatusBadge } from "@/components/hire";
import { DataTable, Empty, td, th } from "@/components/kit";
import { buttonClass, cn, PageHeader } from "@/components/ui";
import { LinkTabs } from "@/components/tab-nav";
import { listRoles } from "@/server/roles";
import { todayIST } from "@/lib/dates";

export const metadata: Metadata = { title: "Roles" };

export default async function RolesPage({ searchParams }: PageProps<"/roles">) {
  const user = await requireCapability("pipeline.view");
  const sp = await searchParams;
  const show = sp.show === "all" ? "all" : "live";
  const kind = sp.kind === "INTERN" || sp.kind === "INTERNAL" ? sp.kind : null;
  const rows = (await listRoles(user, { status: show })).filter((r) => !kind || r.kind === kind);
  const open = rows.filter((r) => r.status === "OPEN");
  const seats = open.reduce((t, r) => t + Math.max(0, r.headcount - r.hired), 0);
  const today = todayIST();
  const q = (p: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const next = { show: show === "all" ? "all" : null, kind, ...p };
    for (const [k, v] of Object.entries(next)) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `/roles?${s}` : "/roles";
  };
  return (
    <>
      <PageHeader
        title="Roles"
        description={
          open.length ? (
            <>
              <b>{open.length}</b> open role{open.length === 1 ? "" : "s"} with <b>{seats}</b> seat{seats === 1 ? "" : "s"} still to fill.
            </>
          ) : (
            "Nothing open right now."
          )
        }
        actions={
          can(user, "roles.edit") ? (
            <>
              <Link href="/roles/new?kind=INTERNAL" className={buttonClass("secondary", undefined, "sm")}>
                Internal hire
              </Link>
              <Link href="/roles/new" className={buttonClass("primary", undefined, "sm")}>
                <Plus size={15} aria-hidden /> Intern intake
              </Link>
            </>
          ) : null
        }
        tabs={
          <LinkTabs
            tabs={[
              { href: q({ kind: null }), label: "All", active: !kind },
              { href: q({ kind: "INTERN" }), label: "Interns", active: kind === "INTERN" },
              { href: q({ kind: "INTERNAL" }), label: "Internal", active: kind === "INTERNAL" },
              { href: q({ show: show === "all" ? null : "all" }), label: show === "all" ? "Hide closed" : "Show closed", active: false },
            ]}
          />
        }
      />
      {rows.length ? (
        <DataTable minWidth={900}>
          <thead>
            <tr>
              <th className={th}>Role</th>
              <th className={th}>Status</th>
              {FLOW.slice(0, 5).map((s) => (
                <th key={s} className={th}>
                  {STAGES[s]}
                </th>
              ))}
              <th className={th}>Hired</th>
              <th className={th}>Hire by</th>
              <th className={th}>Last move</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const late = r.targetDate && r.targetDate < today && r.hired < r.headcount && r.status === "OPEN";
              return (
                <tr key={r.id} className="hover:bg-surface-2/60">
                  <td className={td}>
                    <Link href={`/roles/${r.id}`} className="block min-w-[220px]">
                      <span className="font-medium text-ink hover:text-brand">{r.title}</span>
                      <span className="block text-[12px] text-muted">
                        {r.code} · {r.kind === "INTERN" ? ROLE_KINDS.INTERN : EMPLOYMENT_TYPES[r.employmentType]}
                        {r.trackName ? ` · ${r.trackName}` : ""}
                        {r.cohort ? ` · ${r.cohort}` : ""}
                      </span>
                    </Link>
                  </td>
                  <td className={td}>
                    <RoleStatusBadge status={r.status} />
                  </td>
                  {FLOW.slice(0, 5).map((s) => (
                    <td key={s} className={cn(td, !r.counts[s] && "text-line-strong")}>
                      {r.counts[s] ?? 0}
                    </td>
                  ))}
                  <td className={cn(td, "font-medium", r.hired >= r.headcount ? "text-ok" : "text-ink")}>
                    {r.hired}/{r.headcount}
                  </td>
                  <td className={cn(td, late && "font-semibold text-bad")}>{day(r.targetDate)}</td>
                  <td className={td}>{r.lastActivity ? ago(r.lastActivity) : "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      ) : (
        <Empty icon={<Briefcase size={18} />} action={can(user, "roles.edit") ? <Link href="/roles/new" className={buttonClass("primary", undefined, "sm")}>Open a role</Link> : null}>
          {can(user, "pipeline.all") ? "No roles yet. Open one for the next intern cohort." : "No roles where you're the hiring manager or recruiter."}
        </Empty>
      )}
    </>
  );
}
