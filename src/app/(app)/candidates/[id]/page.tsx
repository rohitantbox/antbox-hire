import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Code2, FileText, Globe, Link2, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { applications, roles } from "@/db/schema";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { CANDIDATE_SOURCES, STAGES } from "@/lib/values";
import { DialogForm } from "@/components/dialog-form";
import { Field } from "@/components/field";
import { ago, day, OptionSelect, StageBadge } from "@/components/hire";
import { Empty, Panel, Row, Rows } from "@/components/kit";
import { Badge, Input, PageHeader, Property } from "@/components/ui";
import { getCandidate } from "@/server/candidates";
import { listActivePeople, namesOf } from "@/server/people";
import { rolePicker } from "@/server/roles";
import { visibleRoleIds } from "@/server/scope";
import { universityPicker } from "@/server/universities";
import { cohortPicker } from "@/server/cohorts";
import { addToRoleAction, eraseCandidateAction, updateCandidateAction } from "../actions";
import { CandidateFields } from "../candidate-fields";

export const metadata: Metadata = { title: "Candidate" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CandidatePage({ params }: PageProps<"/candidates/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireCapability("pipeline.view");
  const row = await getCandidate(user, id);
  if (!row) notFound();
  const { c, universityName } = row;
  const editor = can(user, "candidates.edit") && !c.erasedAt;
  const ids = await visibleRoleIds(user);
  const [apps, roles_, unis, cohortList, people, names] = await Promise.all([
    db
      .select({ a: applications, roleCode: roles.code, roleTitle: roles.title })
      .from(applications)
      .innerJoin(roles, eq(roles.id, applications.roleId))
      .where(and(eq(applications.candidateId, id), ids ? inArray(applications.roleId, ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]) : undefined))
      .orderBy(desc(applications.createdAt)),
    can(user, "pipeline.edit") ? rolePicker(user) : Promise.resolve([]),
    editor ? universityPicker() : Promise.resolve([]),
    editor ? cohortPicker() : Promise.resolve([]),
    editor ? listActivePeople() : Promise.resolve([]),
    namesOf([c.ownerId, c.referrerId, c.createdById]),
  ]);
  const onRoles = new Set(apps.filter((a) => !["REJECTED", "WITHDRAWN"].includes(a.a.stage)).map((a) => a.a.roleId));
  const links = [
    { href: c.githubUrl, icon: Code2, label: "GitHub" },
    { href: c.portfolioUrl, icon: Globe, label: "Portfolio" },
    { href: c.linkedinUrl, icon: Link2, label: "LinkedIn" },
  ].filter((l) => l.href);
  const hasCv = Boolean(c.cvKey || c.peopleCvFileId);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Candidates", href: "/candidates" }, { label: c.code }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {c.fullName}
            {c.erasedAt ? <Badge>Erased</Badge> : null}
            {c.employeeId ? <Badge tone="ok">In AntBox People</Badge> : null}
          </span>
        }
        description={
          c.erasedAt ? (
            <>Personal details were erased {ago(c.erasedAt)}. Only anonymous numbers remain.</>
          ) : (
            <>
              {[c.currentRole, universityName ?? c.collegeName, c.gradYear ? `graduates ${c.gradYear}` : null].filter(Boolean).join(" · ") || "No details yet"}
              {c.referrerId ? (
                <>
                  {" "}
                  · Referred by <b>{names.get(c.referrerId) ?? "an employee"}</b>
                </>
              ) : null}
            </>
          )
        }
        actions={
          <>
            {editor ? (
              <DialogForm label="Edit" title={`Edit ${c.code}`} action={updateCandidateAction.bind(null, c.id)} submitLabel="Save">
                <CandidateFields c={c} universities={unis} cohorts={cohortList} people={people} />
              </DialogForm>
            ) : null}
            {can(user, "pipeline.edit") && !c.erasedAt && roles_.length ? (
              <DialogForm label="Add to a role" variant="primary" title={`Put ${c.fullName} on a role`} action={addToRoleAction.bind(null, c.id)} submitLabel="Add">
                <Field name="roleId" label="Role">
                  <OptionSelect name="roleId" options={roles_.filter((r) => !onRoles.has(r.id)).map((r) => ({ value: r.id, label: `${r.code} · ${r.title}` }))} placeholder="Pick a role" />
                </Field>
              </DialogForm>
            ) : null}
          </>
        }
      />
      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          <Panel title="Applications" count={apps.length}>
            {apps.length ? (
              <Rows>
                {apps.map(({ a, roleCode, roleTitle }) => (
                  <Row
                    key={a.id}
                    href={`/applications/${a.id}`}
                    title={`${roleTitle}`}
                    why={`${roleCode} · ${a.code} · in ${STAGES[a.stage]} since ${ago(a.stageChangedAt)}`}
                    trailing={<StageBadge stage={a.stage} />}
                  />
                ))}
              </Rows>
            ) : (
              <Empty>Not on any role yet.</Empty>
            )}
          </Panel>
          {!c.erasedAt && (links.length || hasCv) ? (
            <Panel title="Proof of Work">
              <div className="flex flex-wrap gap-2 px-4 md:px-5">
                {links.map((l) => (
                  <a key={l.label} href={l.href!} target="_blank" rel="noreferrer" className="lift inline-flex items-center gap-2 rounded-[10px] border border-line bg-surface px-3 py-2 text-[13px]">
                    <l.icon size={15} aria-hidden className="text-muted" />
                    {l.label}
                  </a>
                ))}
                {hasCv ? (
                  <a href={`/cv/${c.id}`} className="lift inline-flex items-center gap-2 rounded-[10px] border border-line bg-surface px-3 py-2 text-[13px]">
                    <FileText size={15} aria-hidden className="text-muted" />
                    {c.cvName ?? "CV from the referral"}
                  </a>
                ) : null}
              </div>
            </Panel>
          ) : null}
          {c.notes ? (
            <Panel title="Notes">
              <p className="px-4 text-[13.5px] whitespace-pre-line text-ink-2 md:px-5">{c.notes}</p>
            </Panel>
          ) : null}
        </div>
        <aside className="space-y-6">
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-1 text-[13.5px] font-semibold">Details</h2>
            <dl>
              <Property label="Email">{c.email ? <a href={`mailto:${c.email}`} className="text-brand">{c.email}</a> : "-"}</Property>
              <Property label="Mobile">{c.mobile ? <a href={`tel:${c.mobile}`}>{c.mobile}</a> : "-"}</Property>
              <Property label="City">{c.city ?? "-"}</Property>
              <Property label="University">{universityName ? <Link href={`/universities/${c.universityId}`} className="text-brand">{universityName}</Link> : (c.collegeName ?? "-")}</Property>
              <Property label="Degree">{[c.degree, c.branch].filter(Boolean).join(", ") || "-"}</Property>
              <Property label="Source">{CANDIDATE_SOURCES[c.source]}{c.sourceDetail ? ` · ${c.sourceDetail}` : ""}</Property>
              <Property label="Owner">{(c.ownerId && names.get(c.ownerId)) ?? "-"}</Property>
              <Property label="Tags">{c.tags.length ? c.tags.join(", ") : "-"}</Property>
              <Property label="Added">{ago(c.createdAt)}</Property>
            </dl>
          </section>
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-1 flex items-center gap-2 text-[13.5px] font-semibold">
              <ShieldCheck size={15} aria-hidden className="text-muted" /> Privacy
            </h2>
            <dl>
              <Property label="Consent">{c.consentAt ? day(c.consentAt.toISOString().slice(0, 10)) : "Not recorded"}</Property>
              <Property label="How">{c.consentHow ?? "-"}</Property>
              <Property label="Keep until">{c.retainUntil ? day(c.retainUntil) : c.erasedAt ? "Erased" : "While they're in process"}</Property>
            </dl>
            {editor ? (
              <div className="mt-3">
                <DialogForm label="Erase their data" variant="ghost" title={`Erase ${c.fullName}?`} action={eraseCandidateAction.bind(null, c.id)} submitLabel="Erase for good">
                  <p className="text-[13px] text-ink-2">Their name, contact details, links, notes and CV are deleted. The code, source, university and how far they got stay, without anything that identifies them. This can&apos;t be undone.</p>
                  <Field name="reason" label="Why">
                    <Input id="reason" name="reason" placeholder="Asked to be forgotten, retention period over…" />
                  </Field>
                  <Field name="confirm" label="Type ERASE to confirm">
                    <Input id="confirm" name="confirm" autoComplete="off" />
                  </Field>
                </DialogForm>
              </div>
            ) : null}
          </section>
        </aside>
      </div>
    </>
  );
}
