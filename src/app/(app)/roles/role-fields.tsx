import { Field } from "@/components/field";
import { Checkbox, OptionSelect, PersonSelect } from "@/components/hire";
import { Input, Textarea } from "@/components/ui";
import { DEFAULT_ROUNDS, EMPLOYMENT_TYPES, ROLE_KINDS, ROLE_STATUSES, WORK_MODES, type RoleKind } from "@/lib/values";
import { roundsText, type RoleRow } from "@/server/roles";

type Opt = { id: string; name: string };

/** Every field of a role. Used by New and Edit. */
export function RoleFields({
  role,
  kind,
  tracks,
  people,
  budget,
  demand,
  showMoney,
}: {
  role?: RoleRow;
  kind: RoleKind;
  tracks: Opt[];
  people: Opt[];
  budget: { lineId: string; role: string; headcount: number; monthlyCost: number; startMonth: string }[];
  demand: { code: string; clientName: string; functionName: string; stillNeeded: number; forecast: boolean }[];
  showMoney: boolean;
}) {
  const v = (k: keyof RoleRow) => (role?.[k] === null || role?.[k] === undefined ? "" : String(role[k]));
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="kind" label="Kind">
        <OptionSelect name="kind" options={ROLE_KINDS} value={role?.kind ?? kind} />
      </Field>
      <Field name="title" label="Title" className="sm:col-span-1">
        <Input id="title" name="title" defaultValue={v("title")} placeholder={kind === "INTERN" ? "SDE intern, Jan 2027 cohort" : "Customer success lead"} required />
      </Field>
      <Field name="trackId" label="Track">
        <OptionSelect name="trackId" options={tracks.map((t) => ({ value: t.id, label: t.name }))} value={role?.trackId} placeholder="Pick a track" />
      </Field>
      <Field name="employmentType" label="Type">
        <OptionSelect name="employmentType" options={EMPLOYMENT_TYPES} value={role?.employmentType ?? (kind === "INTERN" ? "PAID_INTERN" : "FTE")} />
      </Field>
      <Field name="headcount" label="How many" hint={role?.headcountFromCohorts ? "Set by its cohorts' targets" : undefined}>
        <Input id="headcount" name="headcount" type="number" min={1} max={500} defaultValue={v("headcount") || "1"} readOnly={role?.headcountFromCohorts} />
      </Field>
      <Field name="cohort" label="Cohort" hint="For intern intakes, e.g. Jan 2027">
        <Input id="cohort" name="cohort" defaultValue={v("cohort")} />
      </Field>
      <Field name="location" label="Location">
        <Input id="location" name="location" defaultValue={v("location")} placeholder="Bhubaneswar" />
      </Field>
      <Field name="workMode" label="Work mode">
        <OptionSelect name="workMode" options={WORK_MODES.map((m) => ({ value: m, label: m }))} value={role?.workMode} placeholder="Not set" />
      </Field>
      <Field name="hiringManagerId" label="Hiring manager" hint="Sees this role and the people on it">
        <PersonSelect name="hiringManagerId" people={people} value={role?.hiringManagerId} />
      </Field>
      <Field name="recruiterId" label="Recruiter" hint="Owns the pipeline day to day">
        <PersonSelect name="recruiterId" people={people} value={role?.recruiterId} />
      </Field>
      <Field name="targetDate" label="Hire by">
        <Input id="targetDate" name="targetDate" type="date" defaultValue={v("targetDate")} />
      </Field>
      {role ? (
        <Field name="status" label="Status">
          <OptionSelect name="status" options={ROLE_STATUSES} value={role.status} />
        </Field>
      ) : (
        <Field name="status" label="Start as">
          <OptionSelect name="status" options={{ OPEN: "Open", DRAFT: "Draft" }} value="OPEN" />
        </Field>
      )}
      {showMoney ? (
        <>
          <Field name="payMin" label="Pay band from (₹ a month)" hint="Stipend for interns, monthly CTC for full time">
            <Input id="payMin" name="payMin" inputMode="numeric" defaultValue={v("payMin")} placeholder="20000" />
          </Field>
          <Field name="payMax" label="Pay band to (₹ a month)" hint="Offers above this need an admin's approval">
            <Input id="payMax" name="payMax" inputMode="numeric" defaultValue={v("payMax")} placeholder="25000" />
          </Field>
          <Field name="budgetLineId" label="Budget line in Finance" hint={budget.length ? "From the scenario marked as the budget" : "Finance hasn't shared its budget with Hire yet"}>
            <OptionSelect name="budgetLineId" options={budget.map((b) => ({ value: b.lineId, label: `${b.role} · ${b.headcount} from ${b.startMonth}` }))} value={role?.budgetLineId} placeholder="Not linked" />
          </Field>
        </>
      ) : null}
      <Field name="demandCode" label="Covers client demand (Trail)" hint={demand.length ? "The request this intake is for" : "Trail hasn't shared its requests with Hire yet"}>
        <OptionSelect
          name="demandCode"
          options={demand.map((d) => ({ value: d.code, label: `${d.code} · ${d.clientName} · ${d.stillNeeded} ${d.functionName}${d.forecast ? " (projected)" : ""}` }))}
          value={role?.demandCode}
          placeholder="Not linked"
        />
      </Field>
      <Field name="description" label="What the role is" className="sm:col-span-2" hint="Shown to employees in People when it's open for referrals">
        <Textarea id="description" name="description" defaultValue={v("description")} rows={4} />
      </Field>
      <Field name="rounds" label="Rounds after screening, one per line" className="sm:col-span-2" hint="Kind: name. Kinds are Assignment, Interview, Culture and values, Founder chat">
        <Textarea id="rounds" name="rounds" defaultValue={roundsText(role?.rounds ?? DEFAULT_ROUNDS[role?.kind ?? kind])} rows={4} className="font-mono text-[12.5px]" />
      </Field>
      <div className="sm:col-span-2">
        <Checkbox
          name="headcountFromCohorts"
          defaultChecked={role ? role.headcountFromCohorts : kind === "INTERN"}
          label="Headcount is the total of its cohorts' targets"
          hint="For intakes fed by campuses: link cohorts to this role on a university's page and their targets set how many we hire for"
        />
      </div>
      <div className="sm:col-span-2">
        <Checkbox name="referralsOpen" defaultChecked={role ? role.referralsOpen : kind === "INTERNAL"} label="Open for referrals" hint="Employees see it in AntBox People under Refer someone" />
      </div>
      {role && (role.status === "OPEN" || role.status === "ON_HOLD") ? (
        <Field name="closedReason" label="If closing: why" className="sm:col-span-2">
          <Input id="closedReason" name="closedReason" />
        </Field>
      ) : null}
    </div>
  );
}
