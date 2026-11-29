import type { Metadata } from "next";
import { requireCapability } from "@/lib/session";
import { can } from "@/lib/permissions";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/ui";
import { listActivePeople } from "@/server/people";
import { budgetLines, demand } from "@/server/roles";
import { listTracks } from "@/server/settings";
import { createRoleAction } from "../actions";
import { RoleFields } from "../role-fields";

export const metadata: Metadata = { title: "Open a role" };

export default async function NewRolePage({ searchParams }: PageProps<"/roles/new">) {
  const user = await requireCapability("roles.edit");
  const sp = await searchParams;
  const kind = sp.kind === "INTERNAL" ? "INTERNAL" : "INTERN";
  const [tracks, people, budget, need] = await Promise.all([listTracks(), listActivePeople(), budgetLines(), demand()]);
  return (
    <>
      <PageHeader crumbs={[{ label: "Roles", href: "/roles" }, { label: "New" }]} title="Open a role" description="An intern intake for the bench or Academy, or a position on our own team." />
      <div className="max-w-[760px] rounded-[14px] border border-line bg-surface p-5 md:p-6">
        <ActionForm action={createRoleAction} submitLabel="Open the role" pendingLabel="Opening…">
          <RoleFields kind={kind} tracks={tracks} people={people} budget={budget} demand={need} showMoney={can(user, "offers.view")} />
        </ActionForm>
      </div>
    </>
  );
}
