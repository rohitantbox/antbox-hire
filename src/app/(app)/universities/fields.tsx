import { Field } from "@/components/field";
import { Checkbox, OptionSelect, PersonSelect } from "@/components/hire";
import { Input, Textarea } from "@/components/ui";
import { CONTACT_ROLES, DRIVE_MODES, DRIVE_STATUSES, NOTE_KINDS, UNIVERSITY_STAGES } from "@/lib/values";
import { todayIST } from "@/lib/dates";
import type { campusDrives, universities, universityContacts } from "@/db/schema";

type Uni = typeof universities.$inferSelect;
type Contact = typeof universityContacts.$inferSelect;
type Drive = typeof campusDrives.$inferSelect;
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

export function NoteFields({ contacts }: { contacts: Contact[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="kind" label="What">
        <OptionSelect name="kind" options={NOTE_KINDS} value="CALL" />
      </Field>
      <Field name="happenedOn" label="When">
        <Input id="happenedOn" name="happenedOn" type="date" defaultValue={todayIST()} />
      </Field>
      <Field name="contactId" label="With" className="sm:col-span-2">
        <OptionSelect name="contactId" options={contacts.map((c) => ({ value: c.id, label: c.name }))} placeholder="Nobody in particular" />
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

export function DriveFields({ d, roles }: { d?: Drive; roles: { id: string; code: string; title: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="title" label="Drive" className="sm:col-span-2">
        <Input id="title" name="title" defaultValue={s(d?.title)} placeholder="SDE intake, Jan 2027" />
      </Field>
      <Field name="roleId" label="For role">
        <OptionSelect name="roleId" options={roles.map((r) => ({ value: r.id, label: `${r.code} · ${r.title}` }))} value={d?.roleId} placeholder="Not tied to one role" />
      </Field>
      <Field name="driveOn" label="On">
        <Input id="driveOn" name="driveOn" type="date" defaultValue={s(d?.driveOn)} />
      </Field>
      <Field name="mode" label="Mode">
        <OptionSelect name="mode" options={DRIVE_MODES} value={d?.mode ?? "ON_CAMPUS"} />
      </Field>
      <Field name="status" label="Status">
        <OptionSelect name="status" options={DRIVE_STATUSES} value={d?.status ?? "PLANNED"} />
      </Field>
      <Field name="target" label="Hoping to hire">
        <Input id="target" name="target" inputMode="numeric" defaultValue={s(d?.target)} />
      </Field>
      <Field name="registered" label="Registered">
        <Input id="registered" name="registered" inputMode="numeric" defaultValue={s(d?.registered)} />
      </Field>
      <Field name="appeared" label="Took the test or attended">
        <Input id="appeared" name="appeared" inputMode="numeric" defaultValue={s(d?.appeared)} />
      </Field>
      <Field name="notes" label="Notes" className="sm:col-span-2">
        <Textarea id="notes" name="notes" defaultValue={s(d?.notes)} rows={2} />
      </Field>
    </div>
  );
}
