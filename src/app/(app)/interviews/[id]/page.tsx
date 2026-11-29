import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EyeOff, ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/session";
import { scorecardFor } from "@/lib/settings";
import { INTERVIEW_KINDS, INTERVIEW_STATUSES, OVERALL, SCORE_LABELS } from "@/lib/values";
import { ActionForm, FieldError } from "@/components/action-form";
import { Field } from "@/components/field";
import { ago, day, OverallBadge, when } from "@/components/hire";
import { Panel } from "@/components/kit";
import { cn, PageHeader, Textarea } from "@/components/ui";
import { interviewDetail } from "@/server/pipeline";
import { getSettings } from "@/server/settings";
import { feedbackAction } from "../actions";

export const metadata: Metadata = { title: "Interview" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function InterviewPage({ params }: PageProps<"/interviews/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireUser();
  const iv = await interviewDetail(user, id);
  if (!iv) notFound();
  const settings = await getSettings();
  const points = scorecardFor(settings, iv.i.kind);
  const mine = iv.mine;
  const c = iv.c;

  return (
    <>
      <PageHeader
        crumbs={iv.team ? [{ label: iv.r.code, href: `/roles/${iv.r.id}` }, { label: iv.a.code, href: `/applications/${iv.a.id}` }, { label: iv.i.code }] : [{ label: "My interviews", href: "/interviews" }, { label: iv.i.code }]}
        title={`${c.fullName}: ${iv.i.name}`}
        description={
          <>
            {INTERVIEW_KINDS[iv.i.kind]} for <b>{iv.r.title}</b> · {iv.i.kind === "ASSIGNMENT" ? (iv.i.dueOn ? `due ${day(iv.i.dueOn)}` : "assignment") : when(iv.i.scheduledAt)} · {INTERVIEW_STATUSES[iv.i.status]}
          </>
        }
        actions={
          iv.i.meetingUrl ? (
            <a href={iv.i.meetingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-brand">
              Join the call <ExternalLink size={13} aria-hidden />
            </a>
          ) : null
        }
      />
      <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
        <div className="space-y-10">
          {iv.onPanel ? (
            <Panel title={mine ? "Your scorecard" : "Score this round"} description={mine ? `Submitted ${ago(mine.submittedAt)}${mine.editedAt ? `, edited ${ago(mine.editedAt)}` : ""}. Edits are logged.` : "Score on what you saw, before reading anyone else's. You'll see the panel's once yours is in."}>
              <div className="px-4 md:px-5">
                <ActionForm action={feedbackAction.bind(null, iv.i.id)} submitLabel={mine ? "Update scorecard" : "Submit scorecard"} pendingLabel="Saving…">
                  <div className="space-y-4">
                    {points.map((p, i) => (
                      <fieldset key={p.label} className="rounded-[12px] border border-line bg-surface p-3.5">
                        <legend className="sr-only">{p.label}</legend>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-medium">{p.label}</p>
                            {p.guidance ? <p className="text-[12px] text-muted">{p.guidance}</p> : null}
                          </div>
                          <div className="flex gap-1.5" role="radiogroup" aria-label={p.label}>
                            {[1, 2, 3, 4].map((n) => (
                              <label key={n} className="cursor-pointer">
                                <input type="radio" name={`score_${i}`} value={n} defaultChecked={mine?.scores[p.label] === n} className="peer sr-only" />
                                <span className="flex h-9 w-[68px] flex-col items-center justify-center rounded-[9px] border border-line text-[12px] leading-tight text-ink-2 peer-checked:border-brand peer-checked:bg-brand-soft peer-checked:font-semibold peer-checked:text-brand peer-focus-visible:ring-3 peer-focus-visible:ring-[var(--brand-ring)]">
                                  <span className="tabular-nums">{n}</span>
                                  <span className="text-[10.5px]">{SCORE_LABELS[n]}</span>
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                        <FieldError name={`score_${i}`} />
                      </fieldset>
                    ))}
                  </div>
                  <Field name="overall" label="Overall: should we move them forward?">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(Object.keys(OVERALL) as (keyof typeof OVERALL)[]).map((k) => (
                        <label key={k} className="cursor-pointer">
                          <input type="radio" name="overall" value={k} defaultChecked={mine?.overall === k} className="peer sr-only" />
                          <span
                            className={cn(
                              "flex h-10 items-center justify-center rounded-[10px] border border-line text-[13px] font-medium text-ink-2 peer-focus-visible:ring-3 peer-focus-visible:ring-[var(--brand-ring)]",
                              k.includes("YES") ? "peer-checked:border-ok-dot peer-checked:bg-ok-soft peer-checked:text-ok" : "peer-checked:border-bad-dot peer-checked:bg-bad-soft peer-checked:text-bad",
                            )}
                          >
                            {OVERALL[k]}
                          </span>
                        </label>
                      ))}
                    </div>
                  </Field>
                  <Field name="strengths" label="Strengths, with evidence">
                    <Textarea id="strengths" name="strengths" defaultValue={mine?.strengths ?? ""} rows={3} placeholder="What they did or said that shows it" />
                  </Field>
                  <Field name="concerns" label="Concerns, with evidence">
                    <Textarea id="concerns" name="concerns" defaultValue={mine?.concerns ?? ""} rows={3} />
                  </Field>
                  <Field name="notes" label="Anything else for the team">
                    <Textarea id="notes" name="notes" defaultValue={mine?.notes ?? ""} rows={2} />
                  </Field>
                </ActionForm>
              </div>
            </Panel>
          ) : null}

          <Panel title="The panel's scorecards" count={iv.others.length || undefined}>
            {iv.hiddenCount ? (
              <div className="mx-4 flex items-center gap-3 rounded-[12px] bg-surface-2 px-4 py-3 text-[13px] text-ink-2 md:mx-5">
                <EyeOff size={16} aria-hidden className="text-muted" />
                {iv.hiddenCount} scorecard{iv.hiddenCount === 1 ? " is" : "s are"} in. You&apos;ll see {iv.hiddenCount === 1 ? "it" : "them"} once you submit yours, so your call stays your own.
              </div>
            ) : iv.others.length ? (
              <ul className="space-y-3">
                {iv.others.map((f) => (
                  <li key={f.id} className="rounded-[14px] border border-line bg-surface p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[14px] font-medium">{f.authorName}</p>
                      <OverallBadge overall={f.overall} />
                    </div>
                    <dl className="mt-2 grid gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-2">
                      {Object.entries(f.scores).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3">
                          <dt className="text-muted">{k}</dt>
                          <dd className={cn("font-medium tabular-nums", v <= 1 ? "text-bad" : v >= 4 ? "text-ok" : "text-ink")}>
                            {v} · {SCORE_LABELS[v]}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {f.strengths ? <p className="mt-3 text-[13px] whitespace-pre-line"><b className="font-medium">Strengths.</b> {f.strengths}</p> : null}
                    {f.concerns ? <p className="mt-1.5 text-[13px] whitespace-pre-line"><b className="font-medium">Concerns.</b> {f.concerns}</p> : null}
                    {f.notes ? <p className="mt-1.5 text-[13px] whitespace-pre-line text-ink-2">{f.notes}</p> : null}
                    <p className="mt-2 text-[11.5px] text-muted">
                      {ago(f.submittedAt)}
                      {f.editedAt ? ` · edited ${ago(f.editedAt)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 text-[13px] text-muted md:px-5">No one else has scored this round yet.</p>
            )}
          </Panel>
        </div>
        <aside className="space-y-6">
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13.5px] font-semibold">Panel</h2>
            <ul className="space-y-1.5 text-[13px]">
              {iv.panel.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span>{p.name}</span>
                  <span className={p.submitted ? "text-ok" : "text-muted"}>{p.submitted ? "Scored" : "Waiting"}</span>
                </li>
              ))}
            </ul>
            {iv.referrerName ? <p className="mt-3 text-[12px] text-muted">Referred by {iv.referrerName}, who can&apos;t be on the panel.</p> : null}
          </section>
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13.5px] font-semibold">Before you start</h2>
            <ul className="space-y-1.5 text-[13px]">
              {c.githubUrl ? <li><a className="text-brand" href={c.githubUrl} target="_blank" rel="noreferrer">GitHub</a></li> : null}
              {c.portfolioUrl ? <li><a className="text-brand" href={c.portfolioUrl} target="_blank" rel="noreferrer">Portfolio</a></li> : null}
              {c.linkedinUrl ? <li><a className="text-brand" href={c.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</a></li> : null}
              {c.cvKey || c.peopleCvFileId ? <li><a className="text-brand" href={`/cv/${c.id}`}>CV</a></li> : null}
              {iv.i.briefUrl ? <li><a className="text-brand" href={iv.i.briefUrl} target="_blank" rel="noreferrer">Assignment brief</a></li> : null}
              {iv.i.submissionUrl ? <li><a className="text-brand" href={iv.i.submissionUrl} target="_blank" rel="noreferrer">Their submission</a></li> : null}
              <li className="text-muted">{[c.currentRole, c.degree, c.branch, c.gradYear].filter(Boolean).join(" · ") || "No background added"}</li>
            </ul>
            {iv.team ? (
              <Link href={`/applications/${iv.a.id}`} className="mt-3 inline-block text-[12.5px] text-brand">
                The whole application
              </Link>
            ) : null}
          </section>
        </aside>
      </div>
    </>
  );
}
