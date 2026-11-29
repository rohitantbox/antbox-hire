import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Plus } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import { canMoveCohort, pct } from "@/lib/rules";
import { COHORT_FLOW, COHORT_HINT, COHORT_LOST_REASONS, COHORT_STAGES, DRIVE_MODES, NOTE_KINDS, STAGES } from "@/lib/values";
import { ActionButton } from "@/components/action-button";
import { DialogForm } from "@/components/dialog-form";
import { Field } from "@/components/field";
import { CohortStageBadge, day, OptionSelect, PlanSummary } from "@/components/hire";
import { Empty, Flag, Panel, Row, Rows } from "@/components/kit";
import { buttonClass, cn, PageHeader, Property } from "@/components/ui";
import { cycles, getCohort } from "@/server/cohorts";
import { listActivePeople, namesOf } from "@/server/people";
import { rolePicker } from "@/server/roles";
import { listTracks } from "@/server/settings";
import { getUniversity } from "@/server/universities";
import { loseCohortAction, moveCohortAction, noteAction, updateCohortAction } from "../../universities/actions";
import { CohortFields, NoteFields } from "../../universities/fields";

export const metadata: Metadata = { title: "Cohort" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CohortPage({ params }: PageProps<"/cohorts/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireCapability("universities.view");
  const data = await getCohort(user, id);
  if (!data) notFound();
  const { c, people, notes, plan } = data;
  const edit = can(user, "universities.edit");
  const [roles, tracks, staff, cycleList, account] = await Promise.all([
    edit ? rolePicker(user) : Promise.resolve([]),
    edit ? listTracks() : Promise.resolve([]),
    edit ? listActivePeople() : Promise.resolve([]),
    cycles(),
    getUniversity(user, c.universityId),
  ]);
  const names = await namesOf([c.ownerId, ...notes.map((n) => n.byId)]);
  const today = todayIST();
  const closed = c.stage === "WON" || c.stage === "LOST";
  const at = COHORT_FLOW.indexOf(c.stage);
  const next = !closed && at >= 0 && at < COHORT_FLOW.length - 1 ? COHORT_FLOW[at + 1] : null;
  const funnel: [string, number | null][] = [
    ["Registered", c.registered],
    ["Appeared", c.appeared],
    ["Candidates", c.funnel.candidates],
    ["Screened", c.funnel.screened],
    ["Interviewed", c.funnel.interviewed],
    ["Offered", c.funnel.offered],
    ["Hired", c.funnel.hired],
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Cohorts", href: `/cohorts?cycle=${encodeURIComponent(c.cycle)}` }, { label: c.code }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {c.name}
            <CohortStageBadge stage={c.stage} />
          </span>
        }
        description={
          <>
            <Link href={`/universities/${c.universityId}`} className="font-medium text-ink hover:text-brand">
              {c.universityName}
            </Link>{" "}
            · {c.cycle} · target <b>{c.target}</b> at {c.probability}%
            {c.nextStep ? (
              <>
                {" "}
                · next: <Flag tone={c.nextStepOn && c.nextStepOn <= today ? "bad" : "neutral"}>{c.nextStep}{c.nextStepOn ? ` by ${day(c.nextStepOn)}` : ""}</Flag>
              </>
            ) : null}
          </>
        }
        actions={
          edit ? (
            <>
              {next ? <ActionButton action={moveCohortAction.bind(null, c.universityId, c.id, next)} label={`Move to ${COHORT_STAGES[next]}`} pendingLabel="Moving…" variant="primary" inline /> : null}
              {!closed ? (
                <DialogForm label="Closed: lost" variant="ghost" title={`Close ${c.name} as lost`} action={loseCohortAction.bind(null, c.universityId, c.id)} submitLabel="Close as lost">
                  <Field name="lostReason" label="Why">
                    <OptionSelect name="lostReason" options={COHORT_LOST_REASONS} placeholder="Pick a reason" />
                  </Field>
                </DialogForm>
              ) : (
                <ActionButton action={moveCohortAction.bind(null, c.universityId, c.id, "COMMITTED")} label="Reopen" pendingLabel="…" inline />
              )}
              <DialogForm label="Edit" title={`Edit ${c.name}`} action={updateCohortAction.bind(null, c.universityId, c.id)} submitLabel="Save">
                <CohortFields c={c} roles={roles} tracks={tracks} people={staff} cycles={cycleList} />
              </DialogForm>
              <DialogForm label="Log a touch" title={`Log a conversation about ${c.name}`} action={noteAction.bind(null, c.universityId)} submitLabel="Log it">
                <NoteFields contacts={account?.contacts ?? []} cohorts={[{ id: c.id, name: c.name }]} cohortId={c.id} />
              </DialogForm>
            </>
          ) : null
        }
      />

      {/* The path, as in a CRM: where this cohort is, and each step it can move to. */}
      <ol className="mb-8 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {COHORT_FLOW.map((s, i) => {
          const done = c.stage !== "LOST" && i < at;
          const current = s === c.stage;
          const movable = edit && canMoveCohort(c.stage, s) && !current;
          const body = (
            <>
              <span className="flex items-center gap-1.5 text-[12.5px] font-medium">
                {done ? <Check size={13} aria-hidden /> : null}
                {COHORT_STAGES[s]}
              </span>
              <span className={cn("mt-0.5 block text-[11px]", current ? "text-on-brand/80" : "text-muted")}>{COHORT_HINT[s]}</span>
            </>
          );
          const cls = cn("block h-full rounded-[10px] px-3 py-2 text-left", current ? "bg-brand text-on-brand" : done ? "bg-brand-soft text-brand-strong" : "bg-surface-2 text-ink-2");
          return (
            <li key={s}>
              {movable ? (
                <form action={async () => { "use server"; await moveCohortAction(c.universityId, c.id, s); }} className="h-full">
                  <button type="submit" className={cn(cls, "w-full hover:ring-1 hover:ring-brand/40")} title={`Move to ${COHORT_STAGES[s]}`}>
                    {body}
                  </button>
                </form>
              ) : (
                <div className={cls} aria-current={current ? "step" : undefined}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {c.stage === "LOST" ? (
        <p className="mb-8 rounded-[12px] bg-surface-2 px-4 py-3 text-[13.5px] text-ink-2">
          Closed as lost {c.closedOn ? `on ${day(c.closedOn)}` : ""}: <b>{COHORT_LOST_REASONS[(c.lostReason ?? "OTHER") as keyof typeof COHORT_LOST_REASONS] ?? c.lostReason}</b>. Its target no longer counts.
        </p>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          <section className="rounded-[14px] border border-line bg-surface p-5">
            <PlanSummary plan={plan} />
            <ol className="mt-5 grid grid-cols-4 gap-2 text-center sm:grid-cols-7">
              {funnel.map(([label, n]) => (
                <li key={label} className="rounded-[10px] bg-surface-2 px-2 py-2">
                  <span className={cn("block font-display text-[17px] font-semibold tabular-nums", label === "Hired" && n ? "text-ok" : "")}>{n ?? "-"}</span>
                  <span className="text-[11px] text-muted">{label}</span>
                </li>
              ))}
            </ol>
            {c.funnel.candidates ? <p className="mt-2 text-[12px] text-muted">{pct(c.funnel.hired, c.funnel.candidates)}% of candidates hired so far · {pct(c.funnel.hired, c.target)}% of target.</p> : null}
          </section>

          <Panel
            title="People from this cohort"
            count={people.length}
            action={
              can(user, "candidates.edit") && !closed ? (
                <Link href={`/candidates/new?cohortId=${c.id}${c.roleId ? `&roleId=${c.roleId}` : ""}`} className={buttonClass("secondary", undefined, "sm")}>
                  <Plus size={14} aria-hidden /> Add a candidate
                </Link>
              ) : null
            }
          >
            {people.length ? (
              <Rows>
                {people.map((p, i) => (
                  <Row key={`${p.id}-${i}`} href={p.appId ? `/applications/${p.appId}` : `/candidates/${p.id}`} title={p.name} muted={!!p.erasedAt} why={[p.code, p.roleCode].filter(Boolean).join(" · ")} meta={p.stage ? STAGES[p.stage] : "Not on a role"} />
                ))}
              </Rows>
            ) : (
              <Empty>No candidates yet. Add them as the drive comes in, or tag them with this cohort.</Empty>
            )}
          </Panel>

          <Panel title="Activity" count={notes.length}>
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
              <Empty>Nothing logged about this cohort yet.</Empty>
            )}
          </Panel>
        </div>
        <aside className="space-y-6">
          <section className="rounded-[14px] border border-line bg-surface p-4">
            <h2 className="mb-1 text-[13.5px] font-semibold">Details</h2>
            <dl>
              <Property label="Code">{c.code}</Property>
              <Property label="Account">
                <Link href={`/universities/${c.universityId}`} className="text-brand">
                  {c.universityName}
                </Link>
              </Property>
              <Property label="Cycle">{c.cycle}</Property>
              <Property label="Owner">{(c.ownerId && names.get(c.ownerId)) ?? "-"}</Property>
              <Property label="Fills">{c.roleCode ? <Link href={`/roles/${c.roleId}`} className="text-brand">{c.roleCode} · {c.roleTitle}</Link> : "No role yet"}</Property>
              <Property label="Track">{c.trackName ?? "-"}</Property>
              <Property label="Runs">{DRIVE_MODES[c.mode]}</Property>
              <Property label="Drive">{day(c.driveOn)}</Property>
              <Property label="Join by">{day(c.joinBy)}</Property>
              <Property label="Probability">{c.probability}%</Property>
            </dl>
            {c.notes ? <p className="mt-3 text-[12.5px] whitespace-pre-line text-ink-2">{c.notes}</p> : null}
          </section>
          {account?.contacts.length ? (
            <section className="rounded-[14px] border border-line bg-surface p-4">
              <h2 className="mb-2 text-[13.5px] font-semibold">Contacts at {c.universityName}</h2>
              <ul className="space-y-2 text-[13px]">
                {account.contacts.slice(0, 4).map((x) => (
                  <li key={x.id}>
                    <span className="font-medium">{x.name}</span>
                    <span className="block text-[12px] text-muted">{x.title ?? ""}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </>
  );
}
