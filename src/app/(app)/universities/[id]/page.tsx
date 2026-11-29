import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, Phone, Plus, Star } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { cohortPlan } from "@/lib/rules";
import { can } from "@/lib/permissions";
import { daysFromTodayIST, todayIST } from "@/lib/dates";
import { CONTACT_ROLES, NOTE_KINDS, OPEN_COHORT, STAGES, UNIVERSITY_STAGES, type UniversityStage } from "@/lib/values";
import { ActionButton } from "@/components/action-button";
import { DialogForm } from "@/components/dialog-form";
import { ago, CohortStageBadge, day, Ext, PlanBar, PlanSummary, UniStageBadge } from "@/components/hire";
import { Empty, Flag, Panel, Row, Rows } from "@/components/kit";
import { PageHeader, Property } from "@/components/ui";
import { listActivePeople, namesOf } from "@/server/people";
import { rolePicker } from "@/server/roles";
import { listTracks } from "@/server/settings";
import { cycles } from "@/server/cohorts";
import { getUniversity } from "@/server/universities";
import { contactAction, createCohortAction, noteAction, removeContactAction, stageAction, updateUniversityAction } from "../actions";
import { CohortFields, ContactFields, NoteFields, UniversityFields } from "../fields";

export const metadata: Metadata = { title: "University" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEXT: Partial<Record<UniversityStage, UniversityStage>> = { INTRO: "PITCH", PITCH: "MOU_DRAFT", MOU_DRAFT: "SIGNED", SIGNED: "ACTIVE" };

export default async function UniversityPage({ params }: PageProps<"/universities/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireCapability("universities.view");
  const data = await getUniversity(user, id);
  if (!data) notFound();
  const { u, contacts, notes, cohorts: opps, people: alumni, funnel, plan } = data;
  const edit = can(user, "universities.edit");
  const [people, roles, tracks, cycleList] = await Promise.all([edit ? listActivePeople() : Promise.resolve([]), edit ? rolePicker(user) : Promise.resolve([]), edit ? listTracks() : Promise.resolve([]), cycles()]);
  const names = await namesOf([u.ownerId, ...notes.map((n) => n.n.byId), ...opps.map((c) => c.ownerId)]);
  const open = opps.filter((c) => OPEN_COHORT.includes(c.stage));
  const today = todayIST();
  const late = u.nextStepOn && u.nextStepOn <= today;
  const next = NEXT[u.stage];
  const renewSoon = u.mouRenewsOn && u.mouRenewsOn <= daysFromTodayIST(60);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Universities", href: "/universities" }, { label: u.code }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {u.name}
            <UniStageBadge stage={u.stage} />
          </span>
        }
        description={
          <>
            {[u.city, u.state].filter(Boolean).join(", ")}
            {u.tier ? ` · Tier ${u.tier}` : ""} · owned by {(u.ownerId && names.get(u.ownerId)) ?? "nobody yet"}
            {u.nextStep ? (
              <>
                {" "}
                · next: <Flag tone={late ? "bad" : "neutral"}>{u.nextStep}{u.nextStepOn ? ` by ${day(u.nextStepOn)}` : ""}</Flag>
              </>
            ) : null}
          </>
        }
        actions={
          edit ? (
            <>
              {next ? <ActionButton action={stageAction.bind(null, u.id, next)} label={`Move to ${UNIVERSITY_STAGES[next]}`} pendingLabel="Moving…" inline /> : null}
              <DialogForm label="Edit" title={`Edit ${u.name}`} action={updateUniversityAction.bind(null, u.id)} submitLabel="Save">
                <UniversityFields u={u} people={people} />
              </DialogForm>
              <DialogForm label="Log a touch" title={`Log a conversation with ${u.name}`} action={noteAction.bind(null, u.id)} submitLabel="Log it">
                <NoteFields contacts={contacts} cohorts={open.map((c) => ({ id: c.id, name: c.name }))} />
              </DialogForm>
              <DialogForm label="New cohort" variant="primary" icon={<Plus size={14} aria-hidden />} title={`New cohort at ${u.name}`} action={createCohortAction.bind(null, u.id)} submitLabel="Add cohort">
                <CohortFields roles={roles} tracks={tracks} people={people} cycles={cycleList} />
              </DialogForm>
            </>
          ) : null
        }
      />

      <section className="mb-10 grid gap-6 rounded-[14px] border border-line bg-surface p-5 md:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="mb-2 text-[12.5px] font-medium text-ink-2">Hiring plan from {u.name.split(" (")[0]} · every cycle</p>
          <PlanSummary plan={plan} />
        </div>
        <dl className="grid grid-cols-3 gap-3 self-end text-center">
          {[
            ["Candidates", funnel.candidates],
            ["Interviewed", funnel.interviewed],
            ["Hired", funnel.hired],
          ].map(([label, n]) => (
            <div key={label} className="rounded-[10px] bg-surface-2 px-2 py-2">
              <dd className="font-display text-[18px] font-semibold tabular-nums">{n}</dd>
              <dt className="text-[11px] text-muted">{label}</dt>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          <Panel title="Cohorts" description="Each hiring intake with this campus, like opportunities on an account." count={opps.length}>
            {opps.length ? (
              <ul className="space-y-2.5">
                {opps.map((c) => (
                  <li key={c.id}>
                    <Link href={`/cohorts/${c.id}`} className="lift block rounded-[14px] border border-line bg-surface p-4">
                      <span className="flex flex-wrap items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block text-[14.5px] font-medium text-ink">{c.name}</span>
                          <span className="mt-0.5 block text-[12.5px] text-muted">
                            {c.code} · {c.cycle}
                            {c.roleCode ? ` · fills ${c.roleCode}` : ""}
                            {c.driveOn ? ` · drive ${day(c.driveOn)}` : ""}
                            {c.ownerId && names.get(c.ownerId) ? ` · ${names.get(c.ownerId)}` : ""}
                          </span>
                        </span>
                        <CohortStageBadge stage={c.stage} />
                      </span>
                      <span className="mt-3 flex items-center gap-3 text-[12.5px] tabular-nums">
                        <span className="shrink-0">
                          <b>{c.funnel.hired}</b>
                          <span className="text-muted"> of {c.target} hired · {c.probability}%</span>
                        </span>
                        <PlanBar className="h-1.5" plan={{ ...cohortPlan([{ stage: c.stage, target: c.target, probability: c.probability, hired: c.funnel.hired }]), weighted: 0 }} />
                      </span>
                      {c.nextStep ? <span className={`mt-2 block text-[12px] ${c.nextStepOn && c.nextStepOn <= today ? "font-medium text-bad" : "text-ink-2"}`}>Next: {c.nextStep}{c.nextStepOn ? ` by ${day(c.nextStepOn)}` : ""}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No cohorts yet. Add the next intake you&apos;re discussing with them.</Empty>
            )}
          </Panel>

          <Panel title="Activity" count={notes.length}>
            {notes.length ? (
              <ol className="space-y-4 px-4 md:px-5">
                {notes.map(({ n, cohortName }) => (
                  <li key={n.id} className="border-l-2 border-line pl-4">
                    <p className="text-[12.5px] text-muted">
                      {NOTE_KINDS[n.kind]} · {day(n.happenedOn)} · {(n.byId && names.get(n.byId)) ?? "Someone"}
                      {cohortName ? (
                        <>
                          {" "}
                          · <Link href={`/cohorts/${n.cohortId}`} className="text-brand">{cohortName}</Link>
                        </>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[13.5px] whitespace-pre-line">{n.body}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty>Nothing logged yet. Log each call and visit so the next person picks up where you left off.</Empty>
            )}
          </Panel>

          <Panel title="People from here" count={alumni.length}>
            {alumni.length ? (
              <Rows>
                {alumni.slice(0, 50).map((p, i) => (
                  <Row
                    key={`${p.id}-${i}`}
                    href={`/candidates/${p.id}`}
                    title={p.name}
                    muted={!!p.erasedAt}
                    why={[p.code, p.gradYear ? `class of ${p.gradYear}` : null, p.roleCode].filter(Boolean).join(" · ")}
                    meta={p.stage ? STAGES[p.stage] : "Not on a role"}
                  />
                ))}
              </Rows>
            ) : (
              <Empty>No candidates from here yet.</Empty>
            )}
          </Panel>
        </div>

        <aside className="space-y-6">
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[13.5px] font-semibold">Contacts</h2>
              {edit ? (
                <DialogForm label="Add" triggerClassName="text-[12.5px] text-brand hover:underline" title="Add a contact" action={contactAction.bind(null, u.id, null)} submitLabel="Add">
                  <ContactFields />
                </DialogForm>
              ) : null}
            </div>
            {contacts.length ? (
              <ul className="space-y-3">
                {contacts.map((c) => (
                  <li key={c.id} className="text-[13px]">
                    <p className="flex items-center gap-1.5 font-medium">
                      {c.isPrimary ? <Star size={12} aria-label="Main contact" className="fill-current text-warn" /> : null}
                      {c.name}
                    </p>
                    <p className="text-[12px] text-muted">
                      {[CONTACT_ROLES[c.role as keyof typeof CONTACT_ROLES] ?? c.role, c.title].filter(Boolean).join(" · ")}
                      {c.lastSpokeOn ? ` · spoke ${ago(c.lastSpokeOn)}` : ""}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px]">
                      {c.email ? (
                        <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 text-brand">
                          <Mail size={12} aria-hidden /> Email
                        </a>
                      ) : null}
                      {c.phone ? (
                        <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 text-brand">
                          <Phone size={12} aria-hidden /> {c.phone}
                        </a>
                      ) : null}
                      {edit ? (
                        <DialogForm label="Edit" triggerClassName="text-muted hover:text-ink" title={`Edit ${c.name}`} action={contactAction.bind(null, u.id, c.id)} submitLabel="Save">
                          <ContactFields c={c} />
                        </DialogForm>
                      ) : null}
                      {edit ? <ActionButton action={removeContactAction.bind(null, u.id, c.id)} label="Remove" pendingLabel="…" variant="ghost" inline confirm={`Remove ${c.name}?`} /> : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">No one yet. Start with the placement officer.</p>
            )}
          </section>
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-1 text-[13.5px] font-semibold">Partnership</h2>
            <dl>
              <Property label="MoU">{u.mouUrl ? <Ext href={u.mouUrl}>Open</Ext> : "-"}</Property>
              <Property label="Signed">{day(u.mouSignedOn)}</Property>
              <Property label="Renews">{u.mouRenewsOn ? <span className={renewSoon ? "font-medium text-warn" : ""}>{day(u.mouRenewsOn)}</span> : "-"}</Property>
              <Property label="Student pool">{u.studentPool ?? "-"}</Property>
              <Property label="Website">{u.website ? <Ext href={u.website}>{new URL(u.website).hostname}</Ext> : "-"}</Property>
            </dl>
            {u.notes ? <p className="mt-3 text-[12.5px] whitespace-pre-line text-ink-2">{u.notes}</p> : null}
          </section>
        </aside>
      </div>
    </>
  );
}
