import type { Metadata } from "next";
import { requireCapability } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { OptionSelect } from "@/components/hire";
import { PageHeader } from "@/components/ui";
import { listActivePeople } from "@/server/people";
import { rolePicker } from "@/server/roles";
import { universityPicker } from "@/server/universities";
import { cohortPicker } from "@/server/cohorts";
import { createCandidateAction } from "../actions";
import { CandidateFields } from "../candidate-fields";

export const metadata: Metadata = { title: "Add a candidate" };

export default async function NewCandidatePage({ searchParams }: PageProps<"/candidates/new">) {
  const user = await requireCapability("candidates.edit");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const [unis, cohorts, people, roles] = await Promise.all([universityPicker(), cohortPicker(), listActivePeople(), rolePicker(user)]);
  const cohort = cohorts.find((d) => d.id === str("cohortId"));
  const roleId = str("roleId") ?? cohort?.roleId ?? undefined;
  return (
    <>
      <PageHeader crumbs={[{ label: "Candidates", href: "/candidates" }, { label: "New" }]} title="Add a candidate" description="One record per person. We check email and mobile against everyone in Hire and AntBox People." />
      <div className="max-w-[760px] rounded-[14px] border border-line bg-surface p-5 md:p-6">
        <ActionForm action={createCandidateAction} submitLabel="Add candidate" pendingLabel="Adding…">
          <Field name="roleId" label="Put them on a role">
            <OptionSelect name="roleId" options={roles.map((r) => ({ value: r.id, label: `${r.code} · ${r.title}` }))} value={roleId} placeholder="Not yet" />
          </Field>
          <CandidateFields universities={unis} cohorts={cohorts} people={people} defaults={{ universityId: str("universityId") ?? cohort?.universityId, cohortId: str("cohortId"), source: cohort ? "CAMPUS" : undefined }} isNew />
        </ActionForm>
      </div>
    </>
  );
}
