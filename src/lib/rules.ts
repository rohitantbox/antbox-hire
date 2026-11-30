/**
 * Hire's rules as pure functions, so they're unit-tested and the server and screens agree.
 */
import { addDays, format } from "date-fns";
import { COHORT_FLOW, COMMITTED_COHORT, FLOW, isOpenStage, OPEN_COHORT, stageIndex, type ApplicationStage, type CohortStage, type EmploymentType, type InterviewStatus } from "./values";

// ── Contact details ─────────────────────────────────────────────────────

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normaliseEmail(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().toLowerCase();
  return v || null;
}

export const isEmail = (v: string) => EMAIL.test(v);

/**
 * Digits with a country code: "98765 43210", "098765-43210" and "+91 98765 43210" all become "+919876543210".
 * Ten digits are taken as an Indian number. Returns null when it isn't a phone number at all. Same as People.
 */
export function normaliseMobile(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  const plus = v.startsWith("+") || v.startsWith("00");
  let digits = v.replace(/\D/g, "");
  if (v.startsWith("00")) digits = digits.slice(2);
  if (!plus) {
    if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
    if (digits.length === 10) return `+91${digits}`;
    if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
    return null;
  }
  return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
}

/** What two phone numbers are compared on: the last ten digits (employee numbers are stored loosely). */
export function phoneKey(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : null;
}

/** A link someone typed: adds https:// when missing; null when it isn't a web link. */
export function normaliseUrl(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    if (!["http:", "https:"].includes(u.protocol) || !u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

// ── Pipeline ────────────────────────────────────────────────────────────

/**
 * Where an application can go from here. Forward any number of steps (skipping is allowed: an internal move may go
 * straight to interviews), back one step to undo, or end it. Ended applications can be reopened into the process (Applied to Interviews), never to Offer or Hired.
 */
export function canMove(from: ApplicationStage, to: ApplicationStage): boolean {
  if (from === to) return false;
  // Hired only through an accepted offer, never by moving; and nothing leaves Hired.
  if (to === "HIRED" || from === "HIRED") return false;
  if (to === "REJECTED" || to === "WITHDRAWN") return isOpenStage(from);
  // Reopening an ended application goes back into the process, never straight to an offer.
  if (!isOpenStage(from)) return ["APPLIED", "SCREENING", "ASSIGNMENT", "INTERVIEW"].includes(to);
  return stageIndex(to) > stageIndex(from) || stageIndex(to) === stageIndex(from) - 1;
}

export function nextStage(s: ApplicationStage): ApplicationStage | null {
  const i = stageIndex(s);
  return i >= 0 && i < FLOW.length - 2 ? FLOW[i + 1] : null;
}

/** The furthest of two stages along the flow (for funnels). */
export function furthest(a: ApplicationStage, b: ApplicationStage): ApplicationStage {
  return stageIndex(b) > stageIndex(a) ? b : a;
}

export type PanelState = { status: InterviewStatus; panel: string[]; submitted: string[] };

/**
 * Feedback before a decision: every panel member on every held interview has submitted. Returns who's still owed,
 * per interview, so the screen can say who to chase.
 */
export function missingFeedback(interviews: (PanelState & { id: string; name: string })[]) {
  const out: { id: string; name: string; missing: string[] }[] = [];
  for (const iv of interviews) {
    if (iv.status !== "DONE") continue;
    const missing = iv.panel.filter((p) => !iv.submitted.includes(p));
    if (missing.length) out.push({ id: iv.id, name: iv.name, missing });
  }
  return out;
}

/** Interviews scheduled in the past and not marked done: the decision should wait for them too. */
export function unheld(interviews: { status: InterviewStatus; scheduledAt: Date | null }[], now = new Date()) {
  return interviews.filter((i) => i.status === "SCHEDULED" && i.scheduledAt && i.scheduledAt < now).length;
}

// ── Offers ──────────────────────────────────────────────────────────────

/** Why an offer needs an admin's approval. Empty means the recruiter can send it. */
export function approvalReasons(o: {
  monthlyPay: number;
  employmentType: EmploymentType;
  payMax: number | null;
  budgetMonthly: number | null;
  approvalAbove: number;
  approveAllFte: boolean;
}): string[] {
  const out: string[] = [];
  if (o.approveAllFte && (o.employmentType === "FTE" || o.employmentType === "CONSULTANT")) out.push("Full-time and consultant offers are approved by an admin");
  if (o.payMax !== null && o.monthlyPay > o.payMax) out.push(`Above the role's band (${rupees(o.payMax)} a month)`);
  if (o.budgetMonthly !== null && o.monthlyPay > o.budgetMonthly) out.push(`Above the budget line in Finance (${rupees(o.budgetMonthly)} a month)`);
  if (o.approvalAbove > 0 && o.monthlyPay >= o.approvalAbove) out.push(`${rupees(o.approvalAbove)} a month or more`);
  return out;
}

/** ₹25,000 (Indian grouping). */
export function rupees(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

// ── Privacy ─────────────────────────────────────────────────────────────

/** When a not-hired candidate's personal data should be erased: retention days after their last application ended. */
export function retainUntil(lastEnded: Date | string, retentionDays: number): string {
  const d = typeof lastEnded === "string" ? new Date(`${lastEnded}T00:00:00Z`) : lastEnded;
  return format(addDays(d, retentionDays), "yyyy-MM-dd");
}

// ── Calendar ────────────────────────────────────────────────────────────

/** A Google Calendar "add event" link, so scheduling needs no calendar API. */
export function calendarLink(e: { title: string; start: Date; minutes: number; details?: string; location?: string | null; guests?: string[] }) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(e.start.getTime() + e.minutes * 60_000);
  const p = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(e.start)}/${stamp(end)}` });
  if (e.details) p.set("details", e.details);
  if (e.location) p.set("location", e.location);
  if (e.guests?.length) p.set("add", e.guests.join(","));
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

// ── Numbers ─────────────────────────────────────────────────────────────

export const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : null);

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

// ── Cohorts (campus opportunities) ──────────────────────────────────────

/** Where a cohort can go: forward any number of stages, back one, to Lost from any open stage, or reopen from closed. */
export function canMoveCohort(from: CohortStage, to: CohortStage): boolean {
  if (from === to) return false;
  if (to === "LOST") return OPEN_COHORT.includes(from);
  if (from === "WON" || from === "LOST") return OPEN_COHORT.includes(to);
  const i = COHORT_FLOW.indexOf(from);
  const j = COHORT_FLOW.indexOf(to);
  return j > i || j === i - 1;
}

export type CohortForPlan = { stage: CohortStage; target: number; probability: number; hired: number };

/**
 * The hiring plan from a set of cohorts:
 * - target: what we're hiring for (every cohort that isn't lost; a closed-as-hired cohort counts what it actually hired,
 *   so a shortfall there isn't still 'to hire')
 * - committed: targets the campus has said yes to
 * - weighted: open targets × probability, plus hires already made, the forecast
 * - hired, and the gap still to hire
 */
export function cohortPlan(list: CohortForPlan[]) {
  let target = 0;
  let committed = 0;
  let weighted = 0;
  let hired = 0;
  let open = 0;
  for (const c of list) {
    hired += c.hired;
    if (c.stage === "LOST") continue;
    const t = c.stage === "WON" ? c.hired : c.target;
    target += t;
    if (COMMITTED_COHORT.includes(c.stage)) committed += t;
    if (c.stage === "WON") weighted += c.hired;
    else {
      open++;
      weighted += Math.max(c.hired, (c.target * c.probability) / 100);
    }
  }
  return { target, committed, weighted: Math.round(weighted), hired, gap: Math.max(0, target - hired), open };
}

/** A role fed by cohorts hires for the sum of their targets (lost cohorts don't count). Never below one. */
export function headcountFromCohorts(list: { stage: CohortStage; target: number }[]) {
  return Math.max(1, list.filter((c) => c.stage !== "LOST").reduce((t, c) => t + c.target, 0));
}
