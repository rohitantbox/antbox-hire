import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CalendarPlus, Check, Clock, ExternalLink } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { calendarLink, nextStage, rupees } from "@/lib/rules";
import { CANDIDATE_SOURCES, INTERVIEW_KINDS, INTERVIEW_STATUSES, isOpenStage, OFFER_STATUSES, REJECT_REASONS, STAGES, type ApplicationStage, type RejectReason } from "@/lib/values";
import { ActionButton } from "@/components/action-button";
import { DialogForm } from "@/components/dialog-form";
import { Field } from "@/components/field";
import { ago, day, OfferBadge, OptionSelect, OverallBadge, PersonSelect, StageBadge, when } from "@/components/hire";
import { Empty, Panel } from "@/components/kit";
import { Badge, Input, PageHeader, Property, Textarea } from "@/components/ui";
import { listActivePeople } from "@/server/people";
import { getApplication } from "@/server/pipeline";
import { getSettings } from "@/server/settings";
import { interviewStatusAction, moveAction, nextStageAction, offerDraftAction, offerStepAction, scheduleAction, submissionAction } from "../actions";

export const metadata: Metadata = { title: "Application" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireCapability("pipeline.view");
  const app = await getApplication(user, id);
  if (!app) notFound();
  const { a, c, r } = app;
  const edit = can(user, "pipeline.edit") && !c.erasedAt;
  const open = isOpenStage(a.stage);
  const [people, settings] = await Promise.all([edit ? listActivePeople() : Promise.resolve([]), getSettings()]);
  const panelPeople = people.filter((p) => p.id !== c.referrerId);
  const next = nextStage(a.stage);
  const blocked = app.blockers.missing.length > 0 || app.blockers.unheld > 0;
  const liveOffer = app.offers.find((o) => ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT"].includes(o.status));
  const showMoney = can(user, "offers.view");
  // The next round the role expects that hasn't been scheduled yet.
  const done = new Set(app.interviews.map((i) => i.name));
  const nextRound = [{ kind: "SCREEN" as const, name: "Screening call" }, ...r.rounds].find((x) => !done.has(x.name));
  const moveTargets = (Object.keys(STAGES) as ApplicationStage[]).filter((s) => s !== a.stage && s !== "HIRED" && s !== "REJECTED" && s !== "WITHDRAWN");

  return (
    <>
      <PageHeader
        crumbs={[
          { label: r.code, href: `/roles/${r.id}` },
          { label: a.code },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <Link href={`/candidates/${c.id}`} className="hover:text-brand">
              {c.fullName}
            </Link>
            <StageBadge stage={a.stage} />
          </span>
        }
        description={
          <>
            For <Link href={`/roles/${r.id}`} className="font-medium text-ink hover:text-brand">{r.title}</Link> · {CANDIDATE_SOURCES[c.source]}
            {c.referrerId ? <> · referred by <b>{app.names.get(c.referrerId) ?? "an employee"}</b></> : null} · in {STAGES[a.stage]} since {ago(a.stageChangedAt)}
          </>
        }
        actions={
          edit && open ? (
            <>
              {next && next !== "OFFER" ? <ActionButton action={nextStageAction.bind(null, a.id, next)} label={`Move to ${STAGES[next]}`} pendingLabel="Moving…" variant="primary" inline /> : null}
              {a.stage === "INTERVIEW" && !blocked ? <ActionButton action={nextStageAction.bind(null, a.id, "OFFER")} label="Ready for an offer" pendingLabel="Moving…" variant="primary" inline /> : null}
              <DialogForm label="Move…" title="Move to another stage" action={moveAction.bind(null, a.id)} submitLabel="Move">
                <Field name="to" label="To">
                  <OptionSelect name="to" options={moveTargets.map((s) => ({ value: s, label: STAGES[s] }))} value={next ?? undefined} />
                </Field>
                <Field name="note" label="Note (optional)">
                  <Input id="note" name="note" />
                </Field>
                {blocked && can(user, "rules.override") ? (
                  <Field name="override" label="Going to Offer before the feedback is in? Say why" hint="Logged, and shown on the application">
                    <Input id="override" name="override" />
                  </Field>
                ) : null}
              </DialogForm>
              <DialogForm label="Not proceeding" variant="ghost" title={`Not proceeding with ${c.fullName}`} action={moveAction.bind(null, a.id)} submitLabel="Close application">
                <input type="hidden" name="to" value="REJECTED" />
                <Field name="rejectReason" label="Why">
                  <OptionSelect name="rejectReason" options={REJECT_REASONS} placeholder="Pick a reason" />
                </Field>
                <Field name="note" label="Detail for the team" hint="Never shown to the candidate or their referrer">
                  <Textarea id="note" name="note" rows={3} />
                </Field>
                {blocked && can(user, "rules.override") ? (
                  <Field name="override" label="Feedback isn't all in. Say why you're deciding now">
                    <Input id="override" name="override" />
                  </Field>
                ) : null}
              </DialogForm>
              <DialogForm label="Withdrawn" variant="ghost" title="They're out of the process" action={moveAction.bind(null, a.id)} submitLabel="Mark withdrawn">
                <input type="hidden" name="to" value="WITHDRAWN" />
                <Field name="withdrawnBy" label="Who pulled out">
                  <OptionSelect name="withdrawnBy" options={{ THEM: "They did", US: "We did (role closed, filled…)" }} />
                </Field>
                <Field name="note" label="Note">
                  <Input id="note" name="note" />
                </Field>
              </DialogForm>
            </>
          ) : edit && !open && a.stage !== "HIRED" ? (
            <DialogForm label="Reopen" title="Reopen the application" action={moveAction.bind(null, a.id)} submitLabel="Reopen">
              <Field name="to" label="Back to">
                <OptionSelect name="to" options={["APPLIED", "SCREENING", "ASSIGNMENT", "INTERVIEW"].map((s) => ({ value: s, label: STAGES[s as ApplicationStage] }))} value={a.furthestStage === "OFFER" ? "INTERVIEW" : a.furthestStage} />
              </Field>
              <Field name="note" label="Why">
                <Input id="note" name="note" />
              </Field>
            </DialogForm>
          ) : null
        }
      />

      {open && blocked ? (
        <div className="mb-8 flex items-start gap-3 rounded-[12px] border border-warn-dot/30 bg-warn-soft px-4 py-3 text-[13.5px] text-warn">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
          <div>
            <b>Decide after the feedback is in.</b>{" "}
            {app.blockers.missing.map((m) => `${m.missing.join(", ")} still owe${m.missing.length === 1 ? "s" : ""} feedback on ${m.name}`).join("; ")}
            {app.blockers.unheld ? `${app.blockers.missing.length ? ". " : ""}${app.blockers.unheld} interview${app.blockers.unheld === 1 ? " is" : "s are"} past their time but not marked done.` : "."}
          </div>
        </div>
      ) : null}
      {a.overrideReason ? (
        <p className="mb-8 rounded-[12px] bg-surface-2 px-4 py-3 text-[13px] text-ink-2">
          <b>Decided before all feedback was in:</b> {a.overrideReason}
        </p>
      ) : null}
      {a.stage === "REJECTED" ? (
        <p className="mb-8 rounded-[12px] bg-surface-2 px-4 py-3 text-[13.5px] text-ink-2">
          Not proceeding: <b>{REJECT_REASONS[(a.rejectReason ?? "OTHER") as RejectReason]}</b>
          {a.rejectNote ? ` · ${a.rejectNote}` : ""}
        </p>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          <Panel
            title="Rounds"
            count={app.interviews.length}
            action={
              edit && open ? (
                <DialogForm label="Schedule a round" variant="secondary" icon={<CalendarPlus size={14} aria-hidden />} title={`Schedule a round for ${c.fullName}`} action={scheduleAction.bind(null, a.id)} submitLabel="Schedule">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field name="kind" label="Kind">
                      <OptionSelect name="kind" options={INTERVIEW_KINDS} value={nextRound?.kind ?? "INTERVIEW"} />
                    </Field>
                    <Field name="name" label="Round">
                      <Input id="name" name="name" defaultValue={nextRound?.name ?? ""} />
                    </Field>
                    <Field name="scheduledAt" label="When (India time)" hint="Not needed for an assignment">
                      <Input id="scheduledAt" name="scheduledAt" type="datetime-local" />
                    </Field>
                    <Field name="durationMins" label="Minutes">
                      <Input id="durationMins" name="durationMins" type="number" min={10} max={240} defaultValue={45} />
                    </Field>
                    <Field name="meetingUrl" label="Meeting link" className="sm:col-span-2">
                      <Input id="meetingUrl" name="meetingUrl" placeholder="meet.google.com/…" />
                    </Field>
                    <Field name="briefUrl" label="Assignment brief (link)">
                      <Input id="briefUrl" name="briefUrl" placeholder="Only for assignments" />
                    </Field>
                    <Field name="dueOn" label="Assignment due">
                      <Input id="dueOn" name="dueOn" type="date" />
                    </Field>
                    <Field name="panel" label="Panel" className="sm:col-span-2" hint={c.referrerId ? "Their referrer can't be on it." : "Each person scores on their own and sees the others only after."}>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <PersonSelect name="panel" id="panel" people={panelPeople} value={user.id} placeholder="Interviewer" />
                        <PersonSelect name="panel" id="panel2" people={panelPeople} placeholder="+ another" />
                        <PersonSelect name="panel" id="panel3" people={panelPeople} placeholder="+ another" />
                      </div>
                    </Field>
                  </div>
                </DialogForm>
              ) : null
            }
          >
            {app.interviews.length ? (
              <ul className="space-y-3">
                {app.interviews.map((iv) => {
                  const given = iv.panel.filter((p) => p.feedback).length;
                  const guests = [c.email].filter((x): x is string => !!x);
                  return (
                    <li key={iv.id} className="rounded-[14px] border border-line bg-surface p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link href={`/interviews/${iv.id}`} className="text-[14.5px] font-medium text-ink hover:text-brand">
                            {iv.name}
                          </Link>
                          <p className="mt-0.5 text-[12.5px] text-muted">
                            {INTERVIEW_KINDS[iv.kind]} · {iv.kind === "ASSIGNMENT" ? (iv.dueOn ? `due ${day(iv.dueOn)}` : "no due date") : when(iv.scheduledAt)} · {INTERVIEW_STATUSES[iv.status]}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {iv.meetingUrl ? (
                            <a href={iv.meetingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-brand">
                              Join <ExternalLink size={12} aria-hidden />
                            </a>
                          ) : null}
                          {iv.scheduledAt && iv.status === "SCHEDULED" ? (
                            <a
                              href={calendarLink({ title: `${iv.name}: ${c.fullName} (${r.code})`, start: iv.scheduledAt, minutes: iv.durationMins, location: iv.meetingUrl, details: `Scorecard in AntBox Hire after the call.`, guests })}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[12.5px] text-brand"
                            >
                              <CalendarPlus size={12} aria-hidden /> Calendar invite
                            </a>
                          ) : null}
                          {edit && iv.status === "SCHEDULED" ? (
                            <>
                              <ActionButton action={interviewStatusAction.bind(null, a.id, iv.id, "DONE")} label="Held" pendingLabel="…" variant="ghost" inline />
                              <ActionButton action={interviewStatusAction.bind(null, a.id, iv.id, "NO_SHOW")} label="No show" pendingLabel="…" variant="ghost" inline />
                              <ActionButton action={interviewStatusAction.bind(null, a.id, iv.id, "CANCELLED")} label="Cancel" pendingLabel="…" variant="ghost" inline confirm="Cancel this round?" />
                            </>
                          ) : null}
                        </div>
                      </div>
                      {iv.kind === "ASSIGNMENT" ? (
                        <div className="mt-3 flex flex-wrap items-center gap-3 text-[13px]">
                          {iv.briefUrl ? (
                            <a href={iv.briefUrl} target="_blank" rel="noreferrer" className="text-brand">
                              Brief
                            </a>
                          ) : null}
                          {iv.submissionUrl ? (
                            <a href={iv.submissionUrl} target="_blank" rel="noreferrer" className="text-brand">
                              Their submission ({ago(iv.submittedAt)})
                            </a>
                          ) : (
                            <span className="text-muted">Not submitted yet</span>
                          )}
                          {edit ? (
                            <DialogForm label={iv.submissionUrl ? "Change submission" : "Add submission"} triggerClassName="text-[12.5px] text-brand hover:underline" title="Their submission" action={submissionAction.bind(null, a.id, iv.id)} submitLabel="Save">
                              <Field name="submissionUrl" label="Link to what they sent">
                                <Input id="submissionUrl" name="submissionUrl" defaultValue={iv.submissionUrl ?? ""} />
                              </Field>
                            </DialogForm>
                          ) : null}
                        </div>
                      ) : null}
                      <ul className="mt-3 flex flex-wrap gap-2">
                        {iv.panel.map((p) => (
                          <li key={p.id} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12.5px]">
                            {p.feedback ? <Check size={13} aria-hidden className="text-ok" /> : <Clock size={13} aria-hidden className="text-muted" />}
                            {p.name}
                            {p.feedback && (!iv.panel.some((x) => x.id === user.id) || iv.panel.find((x) => x.id === user.id)?.feedback) ? <OverallBadge overall={p.feedback.overall} /> : null}
                          </li>
                        ))}
                      </ul>
                      {given ? (
                        <p className="mt-2 text-[12.5px] text-muted">
                          {given} of {iv.panel.length} scorecards in.{" "}
                          <Link href={`/interviews/${iv.id}`} className="text-brand">
                            Read them
                          </Link>
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty>No rounds yet. {edit && open ? `Next up: ${nextRound?.name ?? "a round"}.` : null}</Empty>
            )}
          </Panel>

          {showMoney && (a.stage === "OFFER" || app.offers.length) ? (
            <Panel
              title="Offer"
              action={
                a.stage === "OFFER" && !liveOffer && can(user, "offers.edit") ? (
                  <DialogForm label="Make an offer" variant="primary" title={`Offer for ${c.fullName}`} action={offerDraftAction.bind(null, a.id)} submitLabel="Save offer">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field name="monthlyPay" label={r.kind === "INTERN" ? "Stipend (₹ a month)" : "Monthly CTC (₹)"} hint={r.payMin || r.payMax ? `Band: ${r.payMin ? rupees(r.payMin) : "?"} to ${r.payMax ? rupees(r.payMax) : "?"}` : undefined}>
                        <Input id="monthlyPay" name="monthlyPay" inputMode="numeric" defaultValue={r.payMax ?? ""} />
                      </Field>
                      <Field name="joiningDate" label="Joins on">
                        <Input id="joiningDate" name="joiningDate" type="date" />
                      </Field>
                      {r.kind === "INTERN" ? (
                        <Field name="endDate" label="Internship ends">
                          <Input id="endDate" name="endDate" type="date" defaultValue={settings.internship_end_date} />
                        </Field>
                      ) : null}
                      <Field name="letterUrl" label="Offer letter (link)" hint="Issued from AntBox People's letters">
                        <Input id="letterUrl" name="letterUrl" />
                      </Field>
                      <Field name="notes" label="Notes" className="sm:col-span-2">
                        <Textarea id="notes" name="notes" rows={2} />
                      </Field>
                    </div>
                  </DialogForm>
                ) : null
              }
            >
              {app.offers.length ? (
                <ul className="space-y-3">
                  {app.offers.map((o) => (
                    <li key={o.id} className="rounded-[14px] border border-line bg-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-[14.5px] font-medium">
                            {rupees(o.monthlyPay)} a month <span className="font-normal text-muted">· joins {day(o.joiningDate)}{o.endDate ? ` · ends ${day(o.endDate)}` : ""}</span>
                          </p>
                          <p className="mt-0.5 text-[12.5px] text-muted">
                            {o.code} · {OFFER_STATUSES[o.status]}
                            {o.approvedById ? ` · approved by ${app.names.get(o.approvedById) ?? "an admin"}` : ""}
                            {o.employeeCode ? ` · People ${o.employeeCode}` : ""}
                          </p>
                        </div>
                        <OfferBadge status={o.status} />
                      </div>
                      {o.approvalReasons.length && o.status === "PENDING_APPROVAL" ? (
                        <ul className="mt-2 list-disc pl-5 text-[12.5px] text-ink-2">
                          {o.approvalReasons.map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ul>
                      ) : null}
                      {o.declineReason ? <p className="mt-2 text-[12.5px] text-ink-2">Why: {o.declineReason}</p> : null}
                      {o.status === "ACCEPTED" && !o.employeeId ? <p className="mt-2 text-[12.5px] text-warn">Waiting for AntBox People to add them. It retries by itself; see Settings → Connections.</p> : null}
                      <OfferSteps appId={a.id} offer={o} canApprove={can(user, "offers.approve")} canEdit={can(user, "offers.edit")} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No offer yet.</Empty>
              )}
            </Panel>
          ) : null}
        </div>

        <aside className="space-y-6">
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-1 text-[13.5px] font-semibold">Candidate</h2>
            <dl>
              <Property label="Email">{c.email ?? "-"}</Property>
              <Property label="Mobile">{c.mobile ?? "-"}</Property>
              <Property label="Education">{[c.degree, c.branch, c.gradYear].filter(Boolean).join(" · ") || "-"}</Property>
              <Property label="Proof of Work">
                <span className="flex gap-2">
                  {c.githubUrl ? <a href={c.githubUrl} target="_blank" rel="noreferrer" className="text-brand">GitHub</a> : null}
                  {c.portfolioUrl ? <a href={c.portfolioUrl} target="_blank" rel="noreferrer" className="text-brand">Portfolio</a> : null}
                  {c.cvKey || c.peopleCvFileId ? <a href={`/cv/${c.id}`} className="text-brand">CV</a> : null}
                  {!c.githubUrl && !c.portfolioUrl && !c.cvKey && !c.peopleCvFileId ? "-" : null}
                </span>
              </Property>
            </dl>
            <Link href={`/candidates/${c.id}`} className="mt-2 inline-block text-[12.5px] text-brand">
              Full profile
            </Link>
          </section>
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13.5px] font-semibold">History</h2>
            <ol className="space-y-2.5">
              {app.events.map((e) => (
                <li key={e.id} className="text-[12.5px]">
                  <span className="text-ink">{e.fromStage ? `${STAGES[e.fromStage]} → ${STAGES[e.toStage]}` : `Added in ${STAGES[e.toStage]}`}</span>
                  <span className="block text-muted">
                    {(e.byId && app.names.get(e.byId)) ?? "Hire"} · {ago(e.at)}
                    {e.note ? ` · ${e.note}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          {a.stage === "HIRED" ? (
            <Badge tone="ok" className="w-full justify-center py-3">
              Hired {ago(a.hiredAt)}
            </Badge>
          ) : null}
        </aside>
      </div>
    </>
  );
}

function OfferSteps({ appId, offer, canApprove, canEdit }: { appId: string; offer: { id: string; status: string; letterUrl: string | null }; canApprove: boolean; canEdit: boolean }) {
  const s = offer.status;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {s === "PENDING_APPROVAL" && canApprove ? (
        <>
          <DialogForm label="Approve" variant="primary" title="Approve this offer" action={offerStepAction.bind(null, appId, offer.id, "approve")} submitLabel="Approve">
            <p className="text-[13px] text-ink-2">The recruiter can send it once you approve.</p>
          </DialogForm>
          <DialogForm label="Send back" title="Send the offer back" action={offerStepAction.bind(null, appId, offer.id, "send_back")} submitLabel="Send back">
            <Field name="reason" label="What should change">
              <Input id="reason" name="reason" />
            </Field>
          </DialogForm>
        </>
      ) : null}
      {s === "APPROVED" && canEdit ? (
        <DialogForm label="Mark as sent" variant="primary" title="Offer sent" action={offerStepAction.bind(null, appId, offer.id, "sent")} submitLabel="Mark sent">
          <Field name="letterUrl" label="Offer letter (link)">
            <Input id="letterUrl" name="letterUrl" defaultValue={offer.letterUrl ?? ""} />
          </Field>
        </DialogForm>
      ) : null}
      {(s === "SENT" || s === "APPROVED") && canEdit ? (
        <>
          <DialogForm label="Accepted" variant={s === "SENT" ? "primary" : "secondary"} title="They accepted" action={offerStepAction.bind(null, appId, offer.id, "accepted")} submitLabel="Hire them">
            <p className="text-[13px] text-ink-2">They move to Hired, the role counts them, and AntBox People gets them as a joiner (onboarding starts there). If they were referred, the referrer sees Hired.</p>
          </DialogForm>
          <DialogForm label="Declined" title="They declined" action={offerStepAction.bind(null, appId, offer.id, "declined")} submitLabel="Record">
            <Field name="reason" label="Why (if they said)">
              <Input id="reason" name="reason" placeholder="Pay, another offer, location…" />
            </Field>
          </DialogForm>
        </>
      ) : null}
      {["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT"].includes(s) && canEdit ? (
        <DialogForm label="Withdraw" variant="ghost" title="Withdraw this offer" action={offerStepAction.bind(null, appId, offer.id, "withdraw")} submitLabel="Withdraw">
          <Field name="reason" label="Why">
            <Input id="reason" name="reason" />
          </Field>
        </DialogForm>
      ) : null}
    </div>
  );
}
