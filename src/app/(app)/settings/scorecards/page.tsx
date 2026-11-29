import type { Metadata } from "next";
import { requireCapability } from "@/lib/session";
import { SCORECARD_KINDS } from "@/lib/settings";
import { INTERVIEW_KINDS, SCORE_LABELS } from "@/lib/values";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Textarea } from "@/components/ui";
import { getSettings } from "@/server/settings";
import { scorecardsAction } from "../actions";

export const metadata: Metadata = { title: "Scorecards" };

export default async function ScorecardsPage() {
  await requireCapability("settings.manage");
  const s = await getSettings();
  return (
    <div className="max-w-[820px] rounded-[14px] border border-line bg-surface p-5">
      <p className="mb-5 text-[13.5px] text-ink-2">
        What each interviewer scores, per kind of round. One point per line, as <code className="rounded bg-surface-2 px-1">Point: what good looks like</code>. Each point is scored 1 to 4 ({Object.values(SCORE_LABELS).join(", ")}), and every scorecard ends with an overall call.
      </p>
      <ActionForm action={scorecardsAction} submitLabel="Save scorecards">
        <div className="grid gap-5 md:grid-cols-2">
          {SCORECARD_KINDS.map((k) => (
            <Field key={k} name={k} label={INTERVIEW_KINDS[k]}>
              <Textarea id={k} name={k} rows={5} defaultValue={s.scorecards[k].map((p) => (p.guidance ? `${p.label}: ${p.guidance}` : p.label)).join("\n")} className="font-mono text-[12.5px]" />
            </Field>
          ))}
        </div>
      </ActionForm>
    </div>
  );
}
