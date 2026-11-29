import { Field } from "@/components/field";
import { Checkbox, OptionSelect, PersonSelect } from "@/components/hire";
import { Input, Textarea } from "@/components/ui";
import { COHORT_LOST_REASONS, COHORT_PROBABILITY, COHORT_STAGES, CONTACT_ROLES, DRIVE_MODES, NOTE_KINDS, UNIVERSITY_STAGES } from "@/lib/values";
import { todayIST } from "@/lib/dates";
import type { cohorts, universities, universityContacts } from "@/db/schema";

type Uni = typeof universities.$inferSelect;
type Contact = typeof universityContacts.$inferSelect;
type Cohort = typeof cohorts.$inferSelect;
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export function UniversityFields({ u, people }: { u?: Uni; people: { id: string; name: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="name" label="Name" className="sm:col-span-2">
        <Input id="name" name="name" defaultValue={s(u?.name)} />
      </Field>
      <Field name="city" label="City">
        <Input id="city" name="city" defaultValue={s(u?.city)} />
      </Field>
      <Field name="state" label="State">
        <Input id="state" name="state" defaultValue={s(u?.state)} />
      </Field>
      <Field name="stage" label="Stage">
        <OptionSelect name="stage" options={UNIVERSITY_STAGES} value={u?.stage ?? "INTRO"} />
      </Field>
      <Field name="tier" label="Tier" hint="Our own read of fit, 1 = best">
        <OptionSelect name="tier" options={{ "1": "Tier 1", "2": "Tier 2", "3": "Tier 3" }} value={s(u?.tier)} placeholder="Not set" />
      </Field>
      <Field name="ownerId" label="Relationship owner">
        <PersonSelect name="ownerId" people={people} value={u?.ownerId} />
      </Field>
      <Field name="studentPool" label="Students we could hire from" hint="Final and pre-final years in the programmes we want">
        <Input id="studentPool" name="studentPool" inputMode="numeric" defaultValue={s(u?.studentPool)} />
      </Field>
      <Field name="website" label="Website">
        <Input id="website" name="website" defaultValue={s(u?.website)} />
      </Field>
      <Field name="mouUrl" label="MoU (link)">
        <Input id="mouUrl" name="mouUrl" defaultValue={s(u?.mouUrl)} />
      </Field>
      <Field name="mouSignedOn" label="MoU signed">
        <Input id="mouSignedOn" name="mouSignedOn" type="date" defaultValue={s(u?.mouSignedOn)} />
      </Field>
      <Field name="mouRenewsOn" label="MoU renews">
        <Input id="mouRenewsOn" name="mouRenewsOn" type="date" defaultValue={s(u?.mouRenewsOn)} />
      </Field>
      <Field name="nextStep" label="Next step">
        <Input id="nextStep" name="nextStep" defaultValue={s(u?.nextStep)} placeholder="Pitch to the TPO" />
      </Field>
      <Field name="nextStepOn" label="By">
        <Input id="nextStepOn" name="nextStepOn" type="date" defaultValue={s(u?.nextStepOn)} />
      </Field>
      <Field name="notes" label="Notes" className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={s(u?.notes)} rows={3} />
      </Field>
    </div>
  );
}

export function ContactFields({ c }: { c?: Contact }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="name" label="Name">
        <Input id="name" name="name" defaultValue={s(c?.name)} />
      </Field>
      <Field name="role" label="Role">
        <OptionSelect name="role" options={CONTACT_ROLES} value={c?.role ?? "TPO"} />
      </Field>
      <Field name="title" label="Title">
        <Input id="title" name="title" defaultValue={s(c?.title)} placeholder="Head of placements" />
      </Field>
      <Field name="lastSpokeOn" label="Last spoke">
        <Input id="lastSpokeOn" name="lastSpokeOn" type="date" defaultValue={s(c?.lastSpokeOn)} />
      </Field>
      <Field name="email" label="Email">
        <Input id="email" name="email" type="email" defaultValue={s(c?.email)} />
      </Field>
      <Field name="phone" label="Phone">
        <Input id="phone" name="phone" defaultValue={s(c?.phone)} />
      </Field>
      <Field name="notes" label="Notes" className="sm:col-span-2">
        <Input id="notes" name="notes" defaultValue={s(c?.notes)} />
      </Field>
      <div className="sm:col-span-2">
        <Checkbox name="isPrimary" label="Main contact" defaultChecked={c?.isPrimary} />
      </div>
    </div>
  );
}

export function NoteFields({ contacts, cohorts: opps = [], cohortId }: { contacts: Contact[]; cohorts?: { id: string; name: string }[]; cohortId?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="kind" label="What">
        <OptionSelect name="kind" options={NOTE_KINDS} value="CALL" />
      </Field>
      <Field name="happenedOn" label="When">
        <Input id="happenedOn" name="happenedOn" type="date" defaultValue={todayIST()} />
      </Field>
      <Field name="contactId" label="With">
        <OptionSelect name="contactId" options={contacts.map((c) => ({ value: c.id, label: c.name }))} placeholder="Nobody in particular" />
      </Field>
      <Field name="cohortId" label="About" hint="The next step goes on the cohort, or on the account">
        <OptionSelect name="cohortId" options={opps.map((c) => ({ value: c.id, label: c.name }))} value={cohortId} placeholder="The account in general" />
      </Field>
      <Field name="body" label="What was said or agreed" className="sm:col-span-2">
        <Textarea id="body" name="body" rows={4} />
      </Field>
      <Field name="nextStep" label="Next step">
        <Input id="nextStep" name="nextStep" />
      </Field>
      <Field name="nextStepOn" label="By">
        <Input id="nextStepOn" name="nextStepOn" type="date" />
      </Field>
    </div>
  );
}

/** Every field of a cohort (the opportunity on an account). */
export function CohortFields({ c, roles, tracks, people, cycles }: { c?: Cohort; roles: { id: string; code: string; title: string }[]; tracks: { id: string; name: string }[]; people: { id: string; name: string }[]; cycles: string[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="name" label="Cohort" className="sm:col-span-2">
        <Input id="name" name="name" defaultValue={s(c?.name)} placeholder="SDE, Jan 2027" />
      </Field>
      <Field name="cycle" label="Hiring cycle" hint="Targets are totalled per cycle">
        <Input id="cycle" name="cycle" defaultValue={s(c?.cycle) || cycles[0] || ""} list="cycles" placeholder="2027 placements" />
        <datalist id="cycles">
          {cycles.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      </Field>
      <Field name="target" label="Target hires">
        <Input id="target" name="target" inputMode="numeric" defaultValue={s(c?.target)} />
      </Field>
      <Field name="stage" label="Stage">
        <OptionSelect name="stage" options={Object.fromEntries(Object.entries(COHORT_STAGES).filter(([k]) => k !== "LOST" || c?.stage === "LOST"))} value={c?.stage ?? "IDENTIFIED"} />
      </Field>
      <Field name="probability" label="Probability %" hint={`Follows the stage (${c ? COHORT_PROBABILITY[c.stage] : 10}%) unless you change it`}>
        <Input id="probability" name="probability" inputMode="numeric" defaultValue={s(c?.probability)} placeholder="From the stage" />
      </Field>
      <Field name="trackId" label="Track">
        <OptionSelect name="trackId" options={tracks.map((t) => ({ value: t.id, label: t.name }))} value={c?.trackId} placeholder="Any" />
      </Field>
      <Field name="roleId" label="Fills role" hint="Its target can set the role's headcount">
        <OptionSelect name="roleId" options={roles.map((r) => ({ value: r.id, label: `${r.code} · ${r.title}` }))} value={c?.roleId} placeholder="Not linked yet" />
      </Field>
      <Field name="mode" label="How it runs">
        <OptionSelect name="mode" options={DRIVE_MODES} value={c?.mode ?? "ON_CAMPUS"} />
      </Field>
      <Field name="ownerId" label="Owner">
        <OptionSelect name="ownerId" options={people.map((p) => ({ value: p.id, label: p.name }))} value={c?.ownerId} placeholder="Me" />
      </Field>
      <Field name="driveOn" label="Drive on">
        <Input id="driveOn" name="driveOn" type="date" defaultValue={s(c?.driveOn)} />
      </Field>
      <Field name="joinBy" label="Hires join by">
        <Input id="joinBy" name="joinBy" type="date" defaultValue={s(c?.joinBy)} />
      </Field>
      <Field name="registered" label="Registered">
        <Input id="registered" name="registered" inputMode="numeric" defaultValue={s(c?.registered)} />
      </Field>
      <Field name="appeared" label="Took the test or attended">
        <Input id="appeared" name="appeared" inputMode="numeric" defaultValue={s(c?.appeared)} />
      </Field>
      <Field name="nextStep" label="Next step">
        <Input id="nextStep" name="nextStep" defaultValue={s(c?.nextStep)} />
      </Field>
      <Field name="nextStepOn" label="By">
        <Input id="nextStepOn" name="nextStepOn" type="date" defaultValue={s(c?.nextStepOn)} />
      </Field>
      {c?.stage === "LOST" ? (
        <Field name="lostReason" label="Why it was lost">
          <OptionSelect name="lostReason" options={COHORT_LOST_REASONS} value={c.lostReason} />
        </Field>
      ) : null}
      <Field name="notes" label="Notes" className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={s(c?.notes)} rows={2} />
      </Field>
    </div>
  );
}
