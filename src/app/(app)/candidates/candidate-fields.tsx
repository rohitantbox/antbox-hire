import { FieldError } from "@/components/action-form";
import { Field } from "@/components/field";
import { Checkbox, OptionSelect, PersonSelect } from "@/components/hire";
import { Input, Textarea } from "@/components/ui";
import { CANDIDATE_SOURCES } from "@/lib/values";
import type { CandidateRow } from "@/server/candidates";

type Opt = { id: string; name: string };

/** Every field of a candidate. Proof of Work first: what they've built matters more than where they studied. */
export function CandidateFields({
  c,
  universities,
  cohorts,
  people,
  defaults = {},
  isNew,
}: {
  c?: CandidateRow;
  universities: { id: string; name: string; city: string | null }[];
  cohorts: { id: string; code: string; name: string; universityName: string }[];
  people: Opt[];
  defaults?: { universityId?: string; cohortId?: string; source?: string };
  isNew?: boolean;
}) {
  const v = (k: keyof CandidateRow) => (c?.[k] === null || c?.[k] === undefined ? "" : String(c[k]));
  return (
    <div className="space-y-6">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-[12px] font-semibold tracking-[0.04em] text-muted uppercase">Who</legend>
        <Field name="fullName" label="Full name" className="sm:col-span-2">
          <Input id="fullName" name="fullName" defaultValue={v("fullName")} required autoComplete="off" />
        </Field>
        <Field name="email" label="Email">
          <Input id="email" name="email" type="email" defaultValue={v("email")} autoComplete="off" />
        </Field>
        <Field name="mobile" label="Mobile">
          <Input id="mobile" name="mobile" type="tel" defaultValue={v("mobile")} placeholder="98765 43210" autoComplete="off" />
        </Field>
        <Field name="city" label="City">
          <Input id="city" name="city" defaultValue={v("city")} />
        </Field>
        <Field name="currentRole" label="Right now" hint="Final-year B.Tech, SDR at a startup…">
          <Input id="currentRole" name="currentRole" defaultValue={v("currentRole")} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-[12px] font-semibold tracking-[0.04em] text-muted uppercase">Proof of Work</legend>
        <Field name="githubUrl" label="GitHub">
          <Input id="githubUrl" name="githubUrl" defaultValue={v("githubUrl")} placeholder="github.com/…" />
        </Field>
        <Field name="portfolioUrl" label="Portfolio or project">
          <Input id="portfolioUrl" name="portfolioUrl" defaultValue={v("portfolioUrl")} placeholder="Something they built" />
        </Field>
        <Field name="linkedinUrl" label="LinkedIn">
          <Input id="linkedinUrl" name="linkedinUrl" defaultValue={v("linkedinUrl")} />
        </Field>
        <Field name="cv" label="CV" hint={c?.cvName ? `Now: ${c.cvName}. Upload to replace.` : "PDF or Word, up to 4 MB"} className="sm:col-span-3">
          <Input id="cv" name="cv" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="pt-1.5" />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-[12px] font-semibold tracking-[0.04em] text-muted uppercase">Education</legend>
        <Field name="universityId" label="University" hint="One we track. Add new ones under Universities.">
          <OptionSelect name="universityId" options={universities.map((u) => ({ value: u.id, label: u.city ? `${u.name}, ${u.city}` : u.name }))} value={c?.universityId ?? defaults.universityId} placeholder="Not one of ours" />
        </Field>
        <Field name="collegeName" label="Or college name">
          <Input id="collegeName" name="collegeName" defaultValue={v("collegeName")} />
        </Field>
        <Field name="degree" label="Degree">
          <Input id="degree" name="degree" defaultValue={v("degree")} placeholder="B.Tech" />
        </Field>
        <Field name="branch" label="Branch or major">
          <Input id="branch" name="branch" defaultValue={v("branch")} placeholder="CSE" />
        </Field>
        <Field name="gradYear" label="Graduates in">
          <Input id="gradYear" name="gradYear" inputMode="numeric" defaultValue={v("gradYear")} placeholder="2027" />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-[12px] font-semibold tracking-[0.04em] text-muted uppercase">Where from</legend>
        <Field name="source" label="Source">
          <OptionSelect name="source" options={Object.fromEntries(Object.entries(CANDIDATE_SOURCES).filter(([k]) => k !== "REFERRAL" || c?.source === "REFERRAL"))} value={c?.source ?? defaults.source ?? "CAMPUS"} />
        </Field>
        <Field name="sourceDetail" label="Detail" hint="Which job board, which leaderboard, who sent them">
          <Input id="sourceDetail" name="sourceDetail" defaultValue={v("sourceDetail")} />
        </Field>
        <Field name="cohortId" label="Campus cohort" hint="Counts them against that cohort's target">
          <OptionSelect name="cohortId" options={cohorts.map((d) => ({ value: d.id, label: `${d.name} · ${d.universityName}` }))} value={c?.cohortId ?? defaults.cohortId} placeholder="None" />
        </Field>
        <Field name="ownerId" label="Owner">
          <PersonSelect name="ownerId" people={people} value={c?.ownerId} />
        </Field>
        <Field name="tags" label="Tags" hint="Comma separated, e.g. react, hackathon-winner" className="sm:col-span-2">
          <Input id="tags" name="tags" defaultValue={c?.tags.join(", ") ?? ""} />
        </Field>
        <Field name="notes" label="Notes" className="sm:col-span-2">
          <Textarea id="notes" name="notes" defaultValue={v("notes")} rows={3} />
        </Field>
      </fieldset>

      {isNew ? (
        <fieldset className="space-y-2 rounded-[12px] bg-surface-2 p-4">
          <Checkbox name="consent" label="They agreed to be considered by AntBox and to be contacted about it." hint="Recorded with the time, for DPDP. Ask before adding someone who hasn't applied." />
          <FieldError name="consent" />
          <Input id="consentHow" name="consentHow" aria-label="How they agreed" placeholder="How: applied on the form, campus registration, said yes on a call…" />
        </fieldset>
      ) : null}
    </div>
  );
}
