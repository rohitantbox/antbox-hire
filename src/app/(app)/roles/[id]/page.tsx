import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus, UserPlus } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { rupees } from "@/lib/rules";
import { EMPLOYMENT_TYPES, FLOW, INTERVIEW_KINDS, REJECT_REASONS, STAGES, type ApplicationStage, type RejectReason } from "@/lib/values";
import { DialogForm } from "@/components/dialog-form";
import { Field } from "@/components/field";
import { ago, STAGE_TONE, CohortStageBadge, day, PlanSummary, RoleStatusBadge, sourceLabel, Votes, when } from "@/components/hire";
import { Dot, Empty, Panel, Row, Rows } from "@/components/kit";
import { buttonClass, cn, PageHeader, Property, Select } from "@/components/ui";
import { listCandidates } from "@/server/candidates";
import { listActivePeople, namesOf } from "@/server/people";
import { roleBoard } from "@/server/pipeline";
import { budgetLines, demand, getRole } from "@/server/roles";
import { listTracks } from "@/server/settings";
import { cohortsForRole, planOf } from "@/server/cohorts";
import { addExistingAction, updateRoleAction } from "../actions";
import { RoleFields } from "../role-fields";

export const metadata: Metadata = { title: "Role" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS: ApplicationStage[] = FLOW;

export default async function RolePage({ params }: PageProps<"/roles/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireCapability("pipeline.view");
  const role = await getRole(user, id);
  if (!role) notFound();
  const editor = can(user, "roles.edit");
  const [board, tracks, people, budget, need, names, pool, feeding] = await Promise.all([
    roleBoard(user, id),
    editor ? listTracks() : Promise.resolve([]),
    editor ? listActivePeople() : Promise.resolve([]),
    budgetLines(),
    demand(),
    namesOf([role.hiringManagerId, role.recruiterId]),
    can(user, "pipeline.edit") ? listCandidates(user, { limit: 300 }) : Promise.resolve([]),
    cohortsForRole(user, id),
  ]);
  const feedPlan = planOf(feeding);
  const live = board.filter((b) => !["REJECTED", "WITHDRAWN"].includes(b.a.stage));
  const ended = board.filter((b) => ["REJECTED", "WITHDRAWN"].includes(b.a.stage));
  const hired = board.filter((b) => b.a.stage === "HIRED").length;
  const onRole = new Set(live.map((b) => b.c.id));
  const budgetLine = budget.find((b) => b.lineId === role.budgetLineId);
  const demandRow = need.find((d) => d.code === role.demandCode);
  const showMoney = can(user, "offers.view");

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Roles", href: "/roles" }, { label: role.code }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {role.title}
            <RoleStatusBadge status={role.status} />
          </span>
        }
        description={
          <>
            <b>{hired}</b> of <b>{role.headcount}</b> hired, <b>{live.length - hired}</b> in the pipeline.
            {role.headcountFromCohorts && feeding.length ? <> Headcount comes from {feeding.length} campus cohort{feeding.length === 1 ? "" : "s"}.</> : null}
            {role.targetDate ? <> Hire by {day(role.targetDate)}.</> : null}
          </>
        }
        actions={
          <>
            {editor ? (
              <DialogForm label="Edit role" title={`Edit ${role.code}`} action={updateRoleAction.bind(null, role.id)} submitLabel="Save">
                <RoleFields role={role} kind={role.kind} tracks={tracks} people={people} budget={budget} demand={need} showMoney={showMoney} />
              </DialogForm>
            ) : null}
            {can(user, "pipeline.edit") && pool.length ? (
              <DialogForm label="Add someone we know" title={`Add to ${role.code}`} action={addExistingAction.bind(null, role.id)} submitLabel="Add to role" icon={<UserPlus size={14} aria-hidden />}>
                <Field name="candidateId" label="Candidate">
                  <Select id="candidateId" name="candidateId" defaultValue="">
                    <option value="">Pick someone</option>
                    {pool
                      .filter((p) => !onRole.has(p.c.id))
                      .map((p) => (
                        <option key={p.c.id} value={p.c.id}>
                          {p.c.fullName} · {p.c.code}
                          {p.universityName ? ` · ${p.universityName}` : ""}
                        </option>
                      ))}
                  </Select>
                </Field>
              </DialogForm>
            ) : null}
            {can(user, "candidates.edit") ? (
              <Link href={`/candidates/new?roleId=${role.id}`} className={buttonClass("primary", undefined, "sm")}>
                <Plus size={15} aria-hidden /> New candidate
              </Link>
            ) : null}
          </>
        }
      />

      {/* The board: one column per stage, scrolls sideways on small screens. */}
      <div className="-mx-4 mb-10 overflow-x-auto px-4 md:-mx-0 md:px-0">
        <div className="grid min-w-[1020px] grid-cols-6 gap-3">
          {COLUMNS.map((stage) => {
            const cards = live.filter((b) => b.a.stage === stage);
            return (
              <section key={stage} className="flex min-h-[200px] flex-col rounded-[16px] bg-surface-2/50 p-2">
                <h2 className="flex items-center justify-between px-1.5 pt-1 pb-2 text-[12.5px] font-semibold text-ink-2">
                  <span className="flex items-center gap-2">
                    <Dot tone={STAGE_TONE[stage]} />
                    {STAGES[stage]}
                  </span>
                  <span className="font-normal text-muted tabular-nums">{cards.length || ""}</span>
                </h2>
                <ul className="space-y-2">
                  {cards.map(({ a, c, votes, nextInterview }) => {
                    const days = Math.floor((Date.now() - a.stageChangedAt.getTime()) / 86_400_000);
                    return (
                      <li key={a.id}>
                        <Link href={`/applications/${a.id}`} className="lift block rounded-[12px] border border-line bg-surface p-3">
                          <span className="block truncate text-[13.5px] font-medium text-ink">{c.fullName}</span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                            {sourceLabel(c.source)}
                            {c.gradYear ? ` · ${c.gradYear}` : ""}
                          </span>
                          <span className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                            <Votes votes={votes} />
                            <span className={cn("ml-auto tabular-nums", stage !== "HIRED" && days >= 7 ? "font-medium text-bad" : "text-muted")}>{nextInterview ? when(nextInterview).replace(/^\w+, /, "") : `${days}d`}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      {feeding.length ? (
        <Panel pane title="Campus cohorts feeding this role" count={feeding.length} className="mb-10" action={<Link href="/cohorts" className="text-[12.5px] text-brand">Pipeline</Link>}>
          <div className="px-4 pt-1 pb-3 md:px-5">
            <PlanSummary plan={feedPlan} compact />
            <ul className="mt-4 divide-y divide-line">
              {feeding.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <Link href={`/cohorts/${c.id}`} className="min-w-0 truncate hover:text-brand">
                    {c.name} · <span className="text-muted">{c.universityName}</span>
                  </Link>
                  <span className="flex shrink-0 items-center gap-3 tabular-nums">
                    <span>
                      {c.funnel.hired}/{c.target}
                    </span>
                    <CohortStageBadge stage={c.stage} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <Panel title="Not proceeding" count={ended.length}>
          {ended.length ? (
            <Rows>
              {ended.slice(0, 40).map(({ a, c }) => (
                <Row
                  key={a.id}
                  href={`/applications/${a.id}`}
                  title={c.fullName}
                  muted
                  why={
                    a.stage === "WITHDRAWN"
                      ? `Withdrew at ${STAGES[a.furthestStage]}${a.withdrawnBy === "US" ? " (we pulled out)" : ""}`
                      : `${REJECT_REASONS[(a.rejectReason ?? "OTHER") as RejectReason]} · at ${STAGES[a.furthestStage]}`
                  }
                  meta={ago(a.stageChangedAt)}
                />
              ))}
            </Rows>
          ) : (
            <Empty>No one has left this role&apos;s pipeline.</Empty>
          )}
        </Panel>
        <aside className="space-y-6">
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-1 text-[13.5px] font-semibold">About the role</h2>
            <dl>
              <Property label="Code">{role.code}</Property>
              <Property label="Type">{EMPLOYMENT_TYPES[role.employmentType]}</Property>
              <Property label="Track">{role.trackName ?? "-"}</Property>
              <Property label="Cohort">{role.cohort ?? "-"}</Property>
              <Property label="Where">{[role.location, role.workMode].filter(Boolean).join(" · ") || "-"}</Property>
              <Property label="Hiring manager">{(role.hiringManagerId && names.get(role.hiringManagerId)) ?? "-"}</Property>
              <Property label="Recruiter">{(role.recruiterId && names.get(role.recruiterId)) ?? "-"}</Property>
              {showMoney ? <Property label="Pay band">{role.payMin || role.payMax ? `${role.payMin ? rupees(role.payMin) : "?"} to ${role.payMax ? rupees(role.payMax) : "?"}` : "-"}</Property> : null}
              {showMoney ? <Property label="Budget">{budgetLine ? `${budgetLine.role} (${budgetLine.headcount})` : role.budgetLineId ? "Line not found" : "-"}</Property> : null}
              <Property label="Covers">{demandRow ? `${demandRow.code} · ${demandRow.clientName}` : (role.demandCode ?? "-")}</Property>
              <Property label="Referrals">{role.referralsOpen ? "Open in People" : "Closed"}</Property>
              <Property label="Opened">{day(role.openedOn)}</Property>
            </dl>
          </section>
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13.5px] font-semibold">Rounds</h2>
            <ol className="space-y-1.5 text-[13px]">
              <li className="text-muted">1. Screening call</li>
              {role.rounds.map((r, i) => (
                <li key={i}>
                  {i + 2}. {r.name} <span className="text-muted">· {INTERVIEW_KINDS[r.kind]}</span>
                </li>
              ))}
            </ol>
          </section>
          {role.description ? (
            <section className="rounded-[14px] border border-line bg-surface p-4">
              <h2 className="mb-2 text-[13.5px] font-semibold">Description</h2>
              <p className="text-[13px] whitespace-pre-line text-ink-2">{role.description}</p>
            </section>
          ) : null}
        </aside>
      </div>
    </>
  );
}
