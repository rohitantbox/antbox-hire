import type { ReactNode } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import { CANDIDATE_SOURCES, COHORT_STAGES, OFFER_STATUSES, OVERALL, OVERALL_TONE, ROLE_STATUSES, STAGES, UNIVERSITY_STAGES, type ApplicationStage, type CandidateSource, type CohortStage, type OfferStatus, type Overall, type RoleStatus, type UniversityStage } from "@/lib/values";
import { Badge, cn, Select } from "./ui";

/** Small display pieces shared by Hire's screens. Server-renderable. */

export const STAGE_TONE: Record<ApplicationStage, "neutral" | "brand" | "ok" | "warn" | "bad"> = {
  APPLIED: "neutral",
  SCREENING: "brand",
  ASSIGNMENT: "brand",
  INTERVIEW: "brand",
  OFFER: "warn",
  HIRED: "ok",
  REJECTED: "neutral",
  WITHDRAWN: "neutral",
};

export function StageBadge({ stage }: { stage: ApplicationStage }) {
  return (
    <Badge tone={STAGE_TONE[stage]} dot>
      {STAGES[stage]}
    </Badge>
  );
}

export function RoleStatusBadge({ status }: { status: RoleStatus }) {
  const tone = status === "OPEN" ? "ok" : status === "ON_HOLD" ? "warn" : status === "DRAFT" ? "brand" : "neutral";
  return (
    <Badge tone={tone} dot>
      {ROLE_STATUSES[status]}
    </Badge>
  );
}

export function OfferBadge({ status }: { status: OfferStatus }) {
  const tone = status === "ACCEPTED" ? "ok" : status === "PENDING_APPROVAL" ? "bad" : status === "APPROVED" || status === "SENT" ? "warn" : "neutral";
  return <Badge tone={tone}>{OFFER_STATUSES[status]}</Badge>;
}

export function OverallBadge({ overall }: { overall: Overall }) {
  return <Badge tone={OVERALL_TONE[overall]}>{OVERALL[overall]}</Badge>;
}

export function UniStageBadge({ stage }: { stage: UniversityStage }) {
  const tone = stage === "ACTIVE" || stage === "SIGNED" ? "ok" : stage === "MOU_DRAFT" ? "warn" : stage === "PAUSED" ? "neutral" : "brand";
  return (
    <Badge tone={tone} dot>
      {UNIVERSITY_STAGES[stage]}
    </Badge>
  );
}

export const sourceLabel = (s: CandidateSource) => CANDIDATE_SOURCES[s];

/** A row of tiny coloured blocks: the panel's overall calls so far. */
export function Votes({ votes }: { votes: Overall[] }) {
  if (!votes.length) return null;
  const c: Record<Overall, string> = { STRONG_YES: "bg-ok-dot", YES: "bg-[oklch(0.75_0.12_150)]", NO: "bg-warn-dot", STRONG_NO: "bg-bad-dot" };
  return (
    <span className="inline-flex items-center gap-0.5" title={votes.map((v) => OVERALL[v]).join(", ")}>
      {votes.map((v, i) => (
        <span key={i} aria-hidden className={cn("h-2.5 w-1.5 rounded-[2px]", c[v])} />
      ))}
      <span className="sr-only">{votes.map((v) => OVERALL[v]).join(", ")}</span>
    </span>
  );
}

// ── Dates ───────────────────────────────────────────────────────────────

const IST = (d: Date) => new Date(d.getTime() + 330 * 60_000);
/** "3 Dec 2026" from a date string. */
export const day = (d: string | null | undefined) => (d ? format(new Date(`${d}T00:00:00`), "d MMM yyyy") : "-");
/** "Thu 3 Dec, 4:30 pm" in India time. */
const WHEN = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const when = (d: Date | null | undefined) => (d ? WHEN.format(d) : "-");
export const ago = (d: Date | string | null | undefined) => (d ? formatDistanceToNowStrict(typeof d === "string" ? new Date(d) : d, { addSuffix: true }) : "-");
/** For datetime-local inputs, in India time. */
export const localInput = (d: Date | null | undefined) => (d ? IST(d).toISOString().slice(0, 16) : "");

// ── Pickers ─────────────────────────────────────────────────────────────

export function PersonSelect({ name, people, value, placeholder = "Nobody", id, required }: { name: string; people: { id: string; name: string }[]; value?: string | null; placeholder?: string; id?: string; required?: boolean }) {
  return (
    <Select id={id ?? name} name={name} defaultValue={value ?? ""} required={required}>
      <option value="">{placeholder}</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </Select>
  );
}

export function OptionSelect({ name, options, value, placeholder, id }: { name: string; options: Record<string, string> | { value: string; label: string }[]; value?: string | null; placeholder?: string; id?: string }) {
  const list = Array.isArray(options) ? options : Object.entries(options).map(([value, label]) => ({ value, label }));
  return (
    <Select id={id ?? name} name={name} defaultValue={value ?? ""}>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {list.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

/** A link out, shown only when there is one. */
export function Ext({ href, children }: { href: string | null | undefined; children: ReactNode }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-brand hover:underline">
      {children}
    </a>
  );
}

export function Checkbox({ name, label, defaultChecked, hint }: { name: string; label: ReactNode; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 text-[13.5px] text-ink">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
      <span>
        {label}
        {hint ? <span className="block text-[12px] text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

// ── Cohorts and the hiring plan ─────────────────────────────────────────

export function CohortStageBadge({ stage }: { stage: CohortStage }) {
  const tone = stage === "WON" ? "ok" : stage === "LOST" ? "neutral" : stage === "COMMITTED" || stage === "DRIVE" ? "brand" : stage === "PROPOSAL" ? "warn" : "neutral";
  return (
    <Badge tone={tone} dot>
      {COHORT_STAGES[stage]}
    </Badge>
  );
}

export type Plan = { target: number; committed: number; weighted: number; hired: number; gap: number };

/**
 * Hired, committed and target on one bar: green is hired, solid purple is committed but not hired yet, pale purple is
 * the rest of the target. The tick is the forecast (open targets weighted by probability, plus hires made).
 */
export function PlanBar({ plan, className }: { plan: Plan; className?: string }) {
  const max = Math.max(1, plan.target, plan.hired);
  const w = (n: number) => `${Math.max(0, Math.min(100, (n / max) * 100))}%`;
  const committedLeft = Math.max(0, plan.committed - plan.hired);
  return (
    <div className={cn("relative h-2.5 w-full overflow-hidden rounded-full bg-brand-soft", className)} role="img" aria-label={`${plan.hired} hired, ${plan.committed} committed, ${plan.target} target, ${plan.weighted} forecast`}>
      <div className="absolute inset-0 flex">
        <span className="h-full shrink-0 bg-ok-dot" style={{ width: w(plan.hired) }} />
        <span className="h-full shrink-0 bg-brand/70" style={{ width: w(committedLeft) }} />
      </div>
      {plan.weighted > 0 ? <span aria-hidden className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: `calc(${w(plan.weighted)} - 1px)` }} /> : null}
    </div>
  );
}

/** The four plan numbers with the bar, for headers and cards. */
export function PlanSummary({ plan, compact = false }: { plan: Plan; compact?: boolean }) {
  const items: [string, number, string?][] = [
    ["Target", plan.target],
    ["Committed", plan.committed],
    ["Forecast", plan.weighted],
    ["Hired", plan.hired, "text-ok"],
  ];
  return (
    <div className={compact ? "space-y-1.5" : "space-y-3"}>
      <dl className={cn("grid grid-cols-4", compact ? "gap-2" : "gap-4")}>
        {items.map(([label, n, tone]) => (
          <div key={label}>
            <dt className={cn("text-muted", compact ? "text-[11px]" : "text-[12.5px]")}>{label}</dt>
            <dd className={cn("font-display font-semibold tabular-nums", compact ? "text-[15px]" : "text-[24px] leading-tight", n > 0 ? tone : undefined)}>{n}</dd>
          </div>
        ))}
      </dl>
      <PlanBar plan={plan} />
    </div>
  );
}
