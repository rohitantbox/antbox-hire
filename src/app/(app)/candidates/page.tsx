import type { Metadata } from "next";
import Link from "next/link";
import { Download, Plus, Users } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { CANDIDATE_SOURCES, STAGES } from "@/lib/values";
import { ago, sourceLabel, StageBadge } from "@/components/hire";
import { DataTable, Empty, td, th } from "@/components/kit";
import { Button, buttonClass, Input, PageHeader, Select } from "@/components/ui";
import { listCandidates } from "@/server/candidates";
import { rolePicker } from "@/server/roles";
import { universityPicker } from "@/server/universities";

export const metadata: Metadata = { title: "Candidates" };

export default async function CandidatesPage({ searchParams }: PageProps<"/candidates">) {
  const user = await requireCapability("pipeline.view");
  const sp = await searchParams;
  const f = Object.fromEntries(["q", "source", "universityId", "stage", "roleId", "tag"].map((k) => [k, typeof sp[k] === "string" ? (sp[k] as string) : ""]));
  const [rows, roles, unis] = await Promise.all([listCandidates(user, f), rolePicker(user), can(user, "universities.view") ? universityPicker() : Promise.resolve([])]);
  const filtered = Object.values(f).some(Boolean);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  return (
    <>
      <PageHeader
        title="Candidates"
        description={
          <>
            <b>{rows.length}</b> {filtered ? "match" : rows.length === 1 ? "person" : "people"}
            {rows.length >= 300 ? " (showing the 300 most recent; narrow the search)" : ""}.
          </>
        }
        actions={
          <>
            {can(user, "pipeline.all") ? (
              <a href={`/api/export/candidates${qs ? `?${qs}` : ""}`} className={buttonClass("secondary", undefined, "sm")}>
                <Download size={14} aria-hidden /> CSV
              </a>
            ) : null}
            {can(user, "candidates.edit") ? (
              <Link href="/candidates/new" className={buttonClass("primary", undefined, "sm")}>
                <Plus size={15} aria-hidden /> Add
              </Link>
            ) : null}
          </>
        }
      />
      <form className="mb-5 grid gap-2 sm:grid-cols-[1.6fr_repeat(4,1fr)_auto]" role="search">
        <Input name="q" defaultValue={f.q} placeholder="Name, email, phone, college or code" aria-label="Search" />
        <Select name="roleId" defaultValue={f.roleId} aria-label="Role">
          <option value="">Any role</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} · {r.title}
            </option>
          ))}
        </Select>
        <Select name="stage" defaultValue={f.stage} aria-label="Stage">
          <option value="">Any stage</option>
          {Object.entries(STAGES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select name="source" defaultValue={f.source} aria-label="Source">
          <option value="">Any source</option>
          {Object.entries(CANDIDATE_SOURCES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select name="universityId" defaultValue={f.universityId} aria-label="University">
          <option value="">Any university</option>
          {unis.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">
            Filter
          </Button>
          {filtered ? (
            <Link href="/candidates" className={buttonClass("ghost")}>
              Clear
            </Link>
          ) : null}
        </div>
      </form>
      {rows.length ? (
        <DataTable minWidth={860}>
          <thead>
            <tr>
              <th className={th}>Person</th>
              <th className={th}>Where they are</th>
              <th className={th}>From</th>
              <th className={th}>Education</th>
              <th className={th}>Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ c, universityName, apps }) => (
              <tr key={c.id} className="hover:bg-surface-2/60">
                <td className={td}>
                  <Link href={`/candidates/${c.id}`} className="block min-w-[200px]">
                    <span className="font-medium text-ink hover:text-brand">{c.fullName}</span>
                    <span className="block text-[12px] text-muted">
                      {c.code}
                      {c.tags.length ? ` · ${c.tags.slice(0, 3).join(", ")}` : ""}
                    </span>
                  </Link>
                </td>
                <td className={`${td} text-left`}>
                  {apps.length ? (
                    <span className="flex flex-col items-start gap-1">
                      {apps.slice(0, 2).map((a) => (
                        <Link key={a.id} href={`/applications/${a.id}`} className="flex items-center gap-2 text-[12.5px] whitespace-nowrap">
                          <StageBadge stage={a.stage} />
                          <span className="text-muted">{a.roleCode}</span>
                        </Link>
                      ))}
                      {apps.length > 2 ? <span className="text-[12px] text-muted">+{apps.length - 2} more</span> : null}
                    </span>
                  ) : (
                    <span className="text-[12.5px] text-muted">Not on a role</span>
                  )}
                </td>
                <td className={`${td} text-left`}>
                  {sourceLabel(c.source)}
                  {c.sourceDetail ? <span className="block text-[12px] text-muted">{c.sourceDetail}</span> : null}
                </td>
                <td className={`${td} text-left`}>
                  {universityName ?? c.collegeName ?? "-"}
                  {c.gradYear || c.branch ? <span className="block text-[12px] text-muted">{[c.degree, c.branch, c.gradYear].filter(Boolean).join(" · ")}</span> : null}
                </td>
                <td className={td}>{ago(c.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      ) : (
        <Empty icon={<Users size={18} />}>{filtered ? "No one matches. Try fewer filters." : "No candidates yet."}</Empty>
      )}
    </>
  );
}
