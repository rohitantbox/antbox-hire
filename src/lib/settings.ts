import { z } from "zod";
import { INTERVIEW_KINDS, type InterviewKind } from "./values";

const days = z.number().int().min(0).max(3650);
const point = z.object({ label: z.string().trim().min(1).max(60), guidance: z.string().trim().max(200).default("") });

/**
 * Every tunable number and list in Hire. Nothing here is hard-coded anywhere else:
 * screens and rules read these through getSettings().
 */
export const SETTING_SCHEMAS = {
  /** Default internship end for new intern offers. */
  internship_end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-07-15"),
  /** An application sitting in one stage longer than this shows as stuck. */
  stuck_after_days: days,
  /** Feedback not in this many hours after the interview shows as late (and goes to Pit). */
  feedback_due_hours: z.number().int().min(1).max(240),
  /** A referral nobody has decided on in this many days shows as waiting too long. */
  referral_waiting_days: days,
  /** Not-hired candidates' personal data is kept this long after their last application ends (DPDP). */
  retention_days: days,
  /** Same email or mobile within this many days counts as a duplicate. */
  duplicate_window_days: days,
  /** Offers at or above this monthly pay always need an admin's approval, whatever the band. 0 = off. */
  approval_above: z.number().int().min(0),
  /** Full-time and consultant offers always need approval. */
  approve_all_fte: z.boolean(),
  /** An admin may approve an offer they made themselves (off: another admin must). */
  allow_self_approval: z.boolean(),
  /** Pit space hiring to-dos go to. */
  pit_space: z.string().regex(/^[A-Za-z][A-Za-z0-9]{1,9}$/, "A Pit space key, like HCD"),
  /** Who gets offer approvals: a People employee id, or "" for every Hire admin. */
  approver_id: z.string(),
  /** What each interviewer scores, per kind of round. */
  scorecards: z.record(z.string(), z.array(point).min(1).max(8)),
} as const;

export type SettingKey = keyof typeof SETTING_SCHEMAS;
export type Settings = { [K in SettingKey]: z.infer<(typeof SETTING_SCHEMAS)[K]> };
export type ScorePoint = { label: string; guidance: string };

export const DEFAULT_SCORECARDS: Record<InterviewKind, ScorePoint[]> = {
  SCREEN: [
    { label: "Communication", guidance: "Clear, structured, listens before answering" },
    { label: "Motivation", guidance: "Knows why AntBox and why this track" },
    { label: "Availability", guidance: "Dates, location and commitment work" },
  ],
  ASSIGNMENT: [
    { label: "Quality of work", guidance: "Correct, complete, would we ship it?" },
    { label: "Thinking", guidance: "Shows why, not just what; sensible trade-offs" },
    { label: "Ownership", guidance: "Went past the brief, on time, explained gaps" },
  ],
  INTERVIEW: [
    { label: "Skills for the role", guidance: "Can do the work of the track on Day 0" },
    { label: "Problem solving", guidance: "Breaks a new problem down, asks good questions" },
    { label: "Communication", guidance: "Explains work clearly to a client" },
    { label: "Learning speed", guidance: "Picks up feedback inside the interview" },
  ],
  CULTURE: [
    { label: "Ownership", guidance: "Talks about what they did, not what happened" },
    { label: "Coachability", guidance: "Takes feedback without defending" },
    { label: "Hunger", guidance: "Has built or shipped something unprompted" },
  ],
  FOUNDER: [
    { label: "Long-term fit", guidance: "Would we be glad they're here in two years?" },
    { label: "Raises the bar", guidance: "Better than the median of the team today" },
  ],
};

export const DEFAULT_SETTINGS: Settings = {
  internship_end_date: "2027-07-15",
  stuck_after_days: 7,
  feedback_due_hours: 24,
  referral_waiting_days: 3,
  retention_days: 365,
  duplicate_window_days: 180,
  approval_above: 0,
  approve_all_fte: true,
  allow_self_approval: false,
  pit_space: "HCD",
  approver_id: "",
  scorecards: DEFAULT_SCORECARDS,
};

/** Stored rows override defaults; a stored value that no longer validates falls back to the default. */
export function mergeSettings(rows: { key: string; value: unknown }[]): Settings {
  const out: Settings = structuredClone(DEFAULT_SETTINGS);
  for (const row of rows) {
    if (!(row.key in SETTING_SCHEMAS)) continue;
    const key = row.key as SettingKey;
    const parsed = SETTING_SCHEMAS[key].safeParse(row.value);
    if (parsed.success) (out as Record<SettingKey, unknown>)[key] = parsed.data;
  }
  // A kind of round missing from the stored scorecards falls back to its default points.
  out.scorecards = { ...DEFAULT_SCORECARDS, ...out.scorecards };
  return out;
}

export function validateSetting<K extends SettingKey>(key: K, value: unknown): { ok: true; value: Settings[K] } | { ok: false; message: string } {
  const parsed = SETTING_SCHEMAS[key].safeParse(value);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "That value isn't valid." };
  return { ok: true, value: parsed.data as Settings[K] };
}

export function scorecardFor(settings: Pick<Settings, "scorecards">, kind: InterviewKind): ScorePoint[] {
  return settings.scorecards[kind] ?? DEFAULT_SCORECARDS[kind] ?? DEFAULT_SCORECARDS.INTERVIEW;
}

export const SCORECARD_KINDS = Object.keys(INTERVIEW_KINDS) as InterviewKind[];
