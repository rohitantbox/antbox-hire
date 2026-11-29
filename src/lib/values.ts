/**
 * Every list of values in Hire, with its labels. Stored as text; the app checks them here.
 * Pure (no server imports) so screens, rules and tests share one source.
 */

const keys = <T extends Record<string, unknown>>(o: T) => Object.keys(o) as (keyof T & string)[];

// ── Roles ───────────────────────────────────────────────────────────────

export const ROLE_KINDS = { INTERN: "Intern intake", INTERNAL: "Internal hire" } as const;
export type RoleKind = keyof typeof ROLE_KINDS;

export const EMPLOYMENT_TYPES = {
  PAID_INTERN: "Paid intern",
  UNPAID_INTERN: "Unpaid intern",
  FTE: "Full time",
  CONSULTANT: "Consultant",
} as const;
export type EmploymentType = keyof typeof EMPLOYMENT_TYPES;

export const ROLE_STATUSES = { DRAFT: "Draft", OPEN: "Open", ON_HOLD: "On hold", FILLED: "Filled", CLOSED: "Closed" } as const;
export type RoleStatus = keyof typeof ROLE_STATUSES;
export const LIVE_ROLE_STATUSES: RoleStatus[] = ["OPEN", "ON_HOLD"];

export const WORK_MODES = ["Office", "Hybrid", "Remote"] as const;

// ── Candidates ──────────────────────────────────────────────────────────

export const CANDIDATE_SOURCES = {
  CAMPUS: "Campus",
  REFERRAL: "Referral",
  LEADERBOARD: "Leaderboard",
  ACADEMY: "Academy",
  LINKEDIN: "LinkedIn",
  JOB_BOARD: "Job board",
  DIRECT: "Applied directly",
  INTERNAL: "Internal move",
  REHIRE: "Rehire",
  OTHER: "Other",
} as const;
export type CandidateSource = keyof typeof CANDIDATE_SOURCES;

// ── Pipeline ────────────────────────────────────────────────────────────

export const STAGES = {
  APPLIED: "Applied",
  SCREENING: "Screening",
  ASSIGNMENT: "Assignment",
  INTERVIEW: "Interviews",
  OFFER: "Offer",
  HIRED: "Hired",
  REJECTED: "Not proceeding",
  WITHDRAWN: "Withdrawn",
} as const;
export type ApplicationStage = keyof typeof STAGES;

/** The stages a live application moves through, in order. */
export const FLOW: ApplicationStage[] = ["APPLIED", "SCREENING", "ASSIGNMENT", "INTERVIEW", "OFFER", "HIRED"];
export const ENDED: ApplicationStage[] = ["HIRED", "REJECTED", "WITHDRAWN"];
export const isOpenStage = (s: ApplicationStage) => !ENDED.includes(s);
export const stageIndex = (s: ApplicationStage) => FLOW.indexOf(s);

export const REJECT_REASONS = {
  SKILLS: "Skill gap",
  COMMUNICATION: "Communication",
  ASSIGNMENT: "Assignment not good enough",
  NO_SUBMISSION: "Didn't submit the assignment",
  FIT: "Not the right fit",
  AVAILABILITY: "Dates don't work",
  PAY: "Pay expectations",
  ROLE_CLOSED: "Role closed or filled",
  NO_SHOW: "Didn't show up",
  OTHER: "Other",
} as const;
export type RejectReason = keyof typeof REJECT_REASONS;

// ── Interviews ──────────────────────────────────────────────────────────

export const INTERVIEW_KINDS = {
  SCREEN: "Screening call",
  ASSIGNMENT: "Assignment",
  INTERVIEW: "Interview",
  CULTURE: "Culture and values",
  FOUNDER: "Founder chat",
} as const;
export type InterviewKind = keyof typeof INTERVIEW_KINDS;

export const INTERVIEW_STATUSES = { SCHEDULED: "Scheduled", DONE: "Done", NO_SHOW: "No show", CANCELLED: "Cancelled" } as const;
export type InterviewStatus = keyof typeof INTERVIEW_STATUSES;

export const OVERALL = { STRONG_YES: "Strong yes", YES: "Yes", NO: "No", STRONG_NO: "Strong no" } as const;
export type Overall = keyof typeof OVERALL;
export const OVERALL_TONE: Record<Overall, "ok" | "brand" | "warn" | "bad"> = { STRONG_YES: "ok", YES: "brand", NO: "warn", STRONG_NO: "bad" };
export const isPositive = (o: Overall) => o === "STRONG_YES" || o === "YES";

/** What each score means, shown beside the scorecard. */
export const SCORE_LABELS: Record<number, string> = { 1: "No evidence", 2: "Some", 3: "Good", 4: "Strong" };

/** Default rounds for a new role, after screening. */
export const DEFAULT_ROUNDS: Record<RoleKind, { kind: InterviewKind; name: string }[]> = {
  INTERN: [
    { kind: "ASSIGNMENT", name: "Proof of Work assignment" },
    { kind: "INTERVIEW", name: "Skills interview" },
    { kind: "CULTURE", name: "Culture and values" },
  ],
  INTERNAL: [
    { kind: "INTERVIEW", name: "Hiring manager" },
    { kind: "ASSIGNMENT", name: "Work sample" },
    { kind: "INTERVIEW", name: "Team panel" },
    { kind: "FOUNDER", name: "Founder chat" },
  ],
};

// ── Offers ──────────────────────────────────────────────────────────────

export const OFFER_STATUSES = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Waiting for approval",
  APPROVED: "Approved",
  SENT: "Sent",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn",
} as const;
export type OfferStatus = keyof typeof OFFER_STATUSES;
export const LIVE_OFFER: OfferStatus[] = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT"];

// ── Universities ────────────────────────────────────────────────────────

/** Matches Pit's University partnership stages, plus Paused. */
export const UNIVERSITY_STAGES = {
  INTRO: "Intro",
  PITCH: "Pitch",
  MOU_DRAFT: "MoU draft",
  SIGNED: "Signed",
  ACTIVE: "Active",
  PAUSED: "Paused",
} as const;
export type UniversityStage = keyof typeof UNIVERSITY_STAGES;
export const PARTNER_STAGES: UniversityStage[] = ["SIGNED", "ACTIVE"];

export const CONTACT_ROLES = {
  TPO: "Placement officer",
  FACULTY: "Faculty",
  LEADERSHIP: "Dean or leadership",
  STUDENT: "Student coordinator",
  ALUMNI: "Alumni",
  OTHER: "Other",
} as const;
export type ContactRole = keyof typeof CONTACT_ROLES;

export const NOTE_KINDS = { CALL: "Call", MEETING: "Meeting", VISIT: "Campus visit", EMAIL: "Email", NOTE: "Note" } as const;
export type NoteKind = keyof typeof NOTE_KINDS;

export const DRIVE_MODES = { ON_CAMPUS: "On campus", VIRTUAL: "Virtual", POOL: "Pool drive" } as const;
export type DriveMode = keyof typeof DRIVE_MODES;

/** A cohort's pipeline, like a CRM opportunity's. Each stage has a default probability that its target turns into hires. */
export const COHORT_STAGES = {
  IDENTIFIED: "Identified",
  TALKING: "Talking",
  PROPOSAL: "Proposal sent",
  COMMITTED: "Committed",
  DRIVE: "Drive on",
  WON: "Closed: hired",
  LOST: "Closed: lost",
} as const;
export type CohortStage = keyof typeof COHORT_STAGES;
export const COHORT_FLOW: CohortStage[] = ["IDENTIFIED", "TALKING", "PROPOSAL", "COMMITTED", "DRIVE", "WON"];
export const OPEN_COHORT: CohortStage[] = ["IDENTIFIED", "TALKING", "PROPOSAL", "COMMITTED", "DRIVE"];
/** From here on the campus has said yes: the target counts as committed. */
export const COMMITTED_COHORT: CohortStage[] = ["COMMITTED", "DRIVE", "WON"];
export const COHORT_PROBABILITY: Record<CohortStage, number> = { IDENTIFIED: 10, TALKING: 25, PROPOSAL: 50, COMMITTED: 80, DRIVE: 90, WON: 100, LOST: 0 };
export const COHORT_HINT: Record<CohortStage, string> = {
  IDENTIFIED: "A campus intake we'd like",
  TALKING: "In conversation with the placement cell",
  PROPOSAL: "Our proposal or drive brief is with them",
  COMMITTED: "They've confirmed slots and dates",
  DRIVE: "The drive is running; candidates are coming in",
  WON: "Done: the hires are made",
  LOST: "Not happening this cycle",
};
export const COHORT_LOST_REASONS = {
  TIMING: "Dates didn't work",
  COMPETITION: "Went with other recruiters",
  POLICY: "College policy (stipend floor, dream offers…)",
  NO_RESPONSE: "Stopped responding",
  QUALITY: "Talent wasn't a fit",
  OURS: "We pulled out",
  OTHER: "Other",
} as const;

// ── Referrals (People's statuses) ───────────────────────────────────────

export type ReferralStatus =
  | "SUBMITTED"
  | "RECEIVED"
  | "DUPLICATE"
  | "IN_REVIEW"
  | "INTERVIEWING"
  | "OFFERED"
  | "HIRED"
  | "NOT_PROCEEDING"
  | "ON_HOLD"
  | "WITHDRAWN";

/** The status a referrer sees in People for each stage. Never interview detail. */
export function referralStatusFor(stage: ApplicationStage): ReferralStatus {
  switch (stage) {
    case "APPLIED":
      return "RECEIVED";
    case "SCREENING":
      return "IN_REVIEW";
    case "ASSIGNMENT":
    case "INTERVIEW":
      return "INTERVIEWING";
    case "OFFER":
      return "OFFERED";
    case "HIRED":
      return "HIRED";
    case "REJECTED":
      return "NOT_PROCEEDING";
    case "WITHDRAWN":
      return "WITHDRAWN";
  }
}

export const RELATIONS: Record<string, string> = {
  WORKED_TOGETHER: "Worked together",
  STUDIED_TOGETHER: "Studied together",
  FRIEND: "Friend",
  FAMILY: "Family",
  OTHER: "Other",
};

export const is = {
  roleKind: (v: unknown): v is RoleKind => typeof v === "string" && v in ROLE_KINDS,
  employmentType: (v: unknown): v is EmploymentType => typeof v === "string" && v in EMPLOYMENT_TYPES,
  roleStatus: (v: unknown): v is RoleStatus => typeof v === "string" && v in ROLE_STATUSES,
  source: (v: unknown): v is CandidateSource => typeof v === "string" && v in CANDIDATE_SOURCES,
  stage: (v: unknown): v is ApplicationStage => typeof v === "string" && v in STAGES,
  rejectReason: (v: unknown): v is RejectReason => typeof v === "string" && v in REJECT_REASONS,
  interviewKind: (v: unknown): v is InterviewKind => typeof v === "string" && v in INTERVIEW_KINDS,
  interviewStatus: (v: unknown): v is InterviewStatus => typeof v === "string" && v in INTERVIEW_STATUSES,
  overall: (v: unknown): v is Overall => typeof v === "string" && v in OVERALL,
  universityStage: (v: unknown): v is UniversityStage => typeof v === "string" && v in UNIVERSITY_STAGES,
  contactRole: (v: unknown): v is ContactRole => typeof v === "string" && v in CONTACT_ROLES,
  noteKind: (v: unknown): v is NoteKind => typeof v === "string" && v in NOTE_KINDS,
  driveMode: (v: unknown): v is DriveMode => typeof v === "string" && v in DRIVE_MODES,
  cohortStage: (v: unknown): v is CohortStage => typeof v === "string" && v in COHORT_STAGES,
};

export const options = <T extends Record<string, string>>(o: T) => keys(o).map((k) => ({ value: k, label: o[k] }));
