import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, Phone, Plus, Star } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { daysFromTodayIST, todayIST } from "@/lib/dates";
import { pct } from "@/lib/rules";
import { CONTACT_ROLES, DRIVE_MODES, DRIVE_STATUSES, NOTE_KINDS, STAGES, UNIVERSITY_STAGES, type UniversityStage } from "@/lib/values";
import { ActionButton } from "@/components/action-button";
import { DialogForm } from "@/components/dialog-form";
import { ago, day, Ext, UniStageBadge } from "@/components/hire";
import { Empty, Flag, Panel, Row, Rows } from "@/components/kit";
import { buttonClass, cn, PageHeader, Property } from "@/components/ui";
import { listActivePeople, namesOf } from "@/server/people";
import { rolePicker } from "@/server/roles";
import { getUniversity } from "@/server/universities";
import { contactAction, driveAction, noteAction, removeContactAction, stageAction, updateUniversityAction } from "../actions";
import { ContactFields, DriveFields, NoteFields, UniversityFields } from "../fields";

export const metadata: Metadata = { title: "University" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEXT: Partial<Record<UniversityStage, UniversityStage>> = { INTRO: "PITCH", PITCH: "MOU_DRAFT", MOU_DRAFT: "SIGNED", SIGNED: "ACTIVE" };

export default async function UniversityPage({ params }: PageProps<"/universities/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireCapability("universities.view");
  const data = await getUniversity(user, id);
  if (!data) notFound();
  const { u, contacts, notes, drives, people: alumni, funnel } = data;
  const edit = can(user, "universities.edit");
  const [people, roles] = await Promise.all([edit ? listActivePeople() : Promise.resolve([]), edit ? rolePicker(user) : Promise.resolve([])]);
  const names = await namesOf([u.ownerId, ...notes.map((n) => n.byId)]);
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
              <DialogForm label="Log a touch" variant="primary" title={`Log a conversation with ${u.name}`} action={noteAction.bind(null, u.id)} submitLabel="Log it">
                <NoteFields contacts={contacts} />
              </DialogForm>
            </>
          ) : null
        }
      />

      <div className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Candidates", funnel.candidates],
          ["Screened", funnel.screened],
          ["Interviewed", funnel.interviewed],
          ["Offered", funnel.offered],
          ["Hired", funnel.hired],
        ].map(([label, n], i) => (
          <div key={label} className="rounded-[14px] border border-line bg-surface p-4">
            <p className="text-[12.5px] text-muted">{label}</p>
            <p className={cn("mt-1.5 font-display text-[24px] leading-none font-semibold tabular-nums", label === "Hired" && Number(n) > 0 && "text-ok")}>{n}</p>
            {i > 0 && funnel.candidates ? <p className="mt-1.5 text-[12px] text-muted">{pct(Number(n), funnel.candidates)}% of candidates</p> : null}
          </div>
        ))}
      </div>

      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          <Panel
            title="Campus drives"
            count={drives.length}
            action={
              edit ? (
                <DialogForm label="Plan a drive" icon={<Plus size={14} aria-hidden />} title={`New drive at ${u.name}`} action={driveAction.bind(null, u.id, null)} submitLabel="Save">
                  <DriveFields roles={roles} />
                </DialogForm>
              ) : null
            }
          >
            {drives.length ? (
              <ul className="space-y-3">
                {drives.map(({ d, roleCode, roleTitle, funnel: f }) => (
                  <li key={d.id} className="rounded-[14px] border border-line bg-surface p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[14.5px] font-medium">{d.title}</p>
                        <p className="mt-0.5 text-[12.5px] text-muted">
                          {d.code} · {DRIVE_MODES[d.mode]} · {day(d.driveOn)} · {DRIVE_STATUSES[d.status]}
                          {roleCode ? ` · for ${roleCode} ${roleTitle}` : ""}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {can(user, "candidates.edit") ? (
                          <Link href={`/candidates/new?driveId=${d.id}`} className={buttonClass("secondary", undefined, "sm")}>
                            Add a candidate
                          </Link>
                        ) : null}
                        {edit ? (
                          <DialogForm label="Edit" variant="ghost" title={`Edit ${d.title}`} action={driveAction.bind(null, u.id, d.id)} submitLabel="Save">
                            <DriveFields d={d} roles={roles} />
                          </DialogForm>
                        ) : null}
                      </div>
                    </div>
                    <ol className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                      {[
                        ["Registered", d.registered],
                        ["Appeared", d.appeared],
                        ["In Hire", f.candidates],
                        ["Interviewed", f.interviewed],
                        ["Offered", f.offered],
                        ["Hired", f.hired],
                      ].map(([label, n]) => (
                        <li key={String(label)} className="rounded-[10px] bg-surface-2 px-2 py-2">
                          <span className="block font-display text-[17px] font-semibold tabular-nums">{n ?? "-"}</span>
                          <span className="text-[11px] text-muted">{label}</span>
                        </li>
                      ))}
                    </ol>
                    {d.target ? <p className="mt-2 text-[12.5px] text-muted">Hoping to hire {d.target}{f.hired ? `; ${f.hired} so far` : ""}.</p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No drives yet.</Empty>
            )}
          </Panel>

          <Panel title="Conversations" count={notes.length}>
            {notes.length ? (
              <ol className="space-y-4 px-4 md:px-5">
                {notes.map((n) => (
                  <li key={n.id} className="border-l-2 border-line pl-4">
                    <p className="text-[12.5px] text-muted">
                      {NOTE_KINDS[n.kind]} · {day(n.happenedOn)} · {(n.byId && names.get(n.byId)) ?? "Someone"}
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
