import type { Metadata } from "next";
import { requireCapability } from "@/lib/session";
import { ActionButton } from "@/components/action-button";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Checkbox, PersonSelect } from "@/components/hire";
import { Panel } from "@/components/kit";
import { Input } from "@/components/ui";
import { hireTeam } from "@/server/people";
import { getSettings, listTracks } from "@/server/settings";
import { addTrackAction, generalAction, trackActiveAction } from "./actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireCapability("settings.manage");
  const [s, tracks, team] = await Promise.all([getSettings(), listTracks({ includeInactive: true }), hireTeam()]);
  const admins = team.filter((t) => t.permissions.includes("hire.admin"));
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_320px]">
      <Panel title="Rules">
        <div className="rounded-[14px] border border-line bg-surface p-5">
          <ActionForm action={generalAction} submitLabel="Save rules">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="stuck_after_days" label="Stuck after (days in one stage)">
                <Input id="stuck_after_days" name="stuck_after_days" type="number" min={1} defaultValue={s.stuck_after_days} />
              </Field>
              <Field name="feedback_due_hours" label="Scorecard due within (hours)" hint="After that it's late, and a to-do goes to Pit">
                <Input id="feedback_due_hours" name="feedback_due_hours" type="number" min={1} defaultValue={s.feedback_due_hours} />
              </Field>
              <Field name="referral_waiting_days" label="Referral decided within (days)">
                <Input id="referral_waiting_days" name="referral_waiting_days" type="number" min={0} defaultValue={s.referral_waiting_days} />
              </Field>
              <Field name="internship_end_date" label="Default internship end">
                <Input id="internship_end_date" name="internship_end_date" type="date" defaultValue={s.internship_end_date} />
              </Field>
              <Field name="retention_days" label="Keep not-hired candidates for (days)" hint="Then they're flagged for erasure (DPDP)">
                <Input id="retention_days" name="retention_days" type="number" min={30} defaultValue={s.retention_days} />
              </Field>
              <Field name="duplicate_window_days" label="Duplicate window (days)">
                <Input id="duplicate_window_days" name="duplicate_window_days" type="number" min={0} defaultValue={s.duplicate_window_days} />
              </Field>
              <Field name="approval_above" label="Always approve offers at or above (₹ a month)" hint="0 = only the band, budget and full-time rules">
                <Input id="approval_above" name="approval_above" inputMode="numeric" defaultValue={s.approval_above} />
              </Field>
              <Field name="approver_id" label="Offer approvals go to" hint="Gets the Pit to-do. Every Hire admin can approve.">
                <PersonSelect name="approver_id" people={admins} value={s.approver_id} placeholder="Pit triage (no owner)" />
              </Field>
              <Field name="pit_space" label="Pit space for hiring to-dos">
                <Input id="pit_space" name="pit_space" defaultValue={s.pit_space} />
              </Field>
              <div className="space-y-3 sm:col-span-2">
                <Checkbox name="approve_all_fte" defaultChecked={s.approve_all_fte} label="Full-time and consultant offers always need approval" />
                <Checkbox name="allow_self_approval" defaultChecked={s.allow_self_approval} label="An admin may approve an offer they made" hint="Off: another admin approves it (four eyes). Turn on only while there's one admin." />
              </div>
            </div>
          </ActionForm>
        </div>
      </Panel>
      <Panel title="Tracks" description="What we hire for. Switched-off tracks stay on old roles.">
        <ul className="mb-4 space-y-1 px-4 md:px-5">
          {tracks.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 border-b border-line py-1.5 text-[13.5px] last:border-0">
              <span className={t.active ? "" : "text-muted line-through"}>{t.name}</span>
              <ActionButton action={trackActiveAction.bind(null, t.id, !t.active)} label={t.active ? "Switch off" : "Switch on"} pendingLabel="…" variant="ghost" inline />
            </li>
          ))}
        </ul>
        <div className="px-4 md:px-5">
          <ActionForm action={addTrackAction} submitLabel="Add track" variant="secondary" className="space-y-2">
            <Field name="name" label="New track">
              <Input id="name" name="name" placeholder="Design" />
            </Field>
          </ActionForm>
        </div>
      </Panel>
    </div>
  );
}
