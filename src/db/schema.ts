import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, pgSchema, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type {
  ApplicationStage,
  CandidateSource,
  CohortStage,
  DriveMode,
  EmploymentType,
  InterviewKind,
  InterviewStatus,
  NoteKind,
  OfferStatus,
  Overall,
  RoleKind,
  RoleStatus,
  UniversityStage,
} from "@/lib/values";

/**
 * Hire's own tables, all in the `hire` schema so Hire can never touch People's, Trail's or Finance's tables.
 * Other apps are read only through the views in ./views.ts. Enumerations are text checked by the app (lib/values.ts),
 * so a new stage or source needs no migration.
 */
export const hire = pgSchema("hire");

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ── Housekeeping ────────────────────────────────────────────────────────

export const settings = hire.table("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedById: uuid("updated_by_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Every change: who, what, old value, new value, when. Personal fields are logged as "changed", never their values. */
export const auditLog = hire.table(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    changes: jsonb("changes").$type<Record<string, { from: unknown; to: unknown }>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId), index("audit_created_idx").on(t.createdAt)],
);

/** Running numbers behind every human code (R-001, C-0001, A-0001…). Never reused. */
export const codeCounters = hire.table("code_counters", {
  scope: text("scope").primaryKey(),
  last: integer("last").notNull(),
});

/**
 * Calls Hire makes to other apps: People (joiners, referral status, roles open for referrals) and Pit (to-dos).
 * Written here first, then sent; retried until accepted. The other app de-duplicates on the idempotency key.
 */
export const outbox = hire.table(
  "outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    target: text("target").$type<"PEOPLE" | "PIT">().notNull(),
    path: text("path").notNull(),
    body: jsonb("body").$type<Record<string, unknown>>().notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    label: text("label").notNull(),
    status: text("status").$type<"PENDING" | "SENT" | "FAILED">().notNull().default("PENDING"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    /** What the other app answered (e.g. People's employee id, Pit's item link). */
    response: jsonb("response").$type<Record<string, unknown>>(),
    byName: text("by_name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [index("outbox_status_idx").on(t.status, t.target)],
);

/** Tracks / functions we hire for (SDE, GTM…). Never deleted; switched off. */
export const tracks = hire.table("tracks", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── University relations ────────────────────────────────────────────────

export const universities = hire.table(
  "universities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    city: text("city"),
    state: text("state"),
    /** 1 = top tier. Our own judgement of fit, not a ranking. */
    tier: integer("tier"),
    stage: text("stage").$type<UniversityStage>().notNull().default("INTRO"),
    /** AntBox person who owns the relationship (People employee id). */
    ownerId: uuid("owner_id"),
    website: text("website"),
    mouUrl: text("mou_url"),
    mouSignedOn: date("mou_signed_on"),
    mouRenewsOn: date("mou_renews_on"),
    /** Final and pre-final year students in the programmes we hire from (approximate). */
    studentPool: integer("student_pool"),
    nextStep: text("next_step"),
    nextStepOn: date("next_step_on"),
    notes: text("notes"),
    createdById: uuid("created_by_id"),
    ...timestamps,
  },
  (t) => [index("universities_stage_idx").on(t.stage)],
);

/** Who we speak with at a university: placement officers, faculty, student coordinators, alumni. */
export const universityContacts = hire.table(
  "university_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    universityId: uuid("university_id")
      .notNull()
      .references(() => universities.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    role: text("role").notNull().default("TPO"),
    title: text("title"),
    email: text("email"),
    phone: text("phone"),
    isPrimary: boolean("is_primary").notNull().default(false),
    lastSpokeOn: date("last_spoke_on"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("university_contacts_uni_idx").on(t.universityId)],
);

/** A running log of conversations with a university. */
export const universityNotes = hire.table(
  "university_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    universityId: uuid("university_id")
      .notNull()
      .references(() => universities.id, { onDelete: "cascade" }),
    /** The cohort (opportunity) it was about, if one. */
    cohortId: uuid("cohort_id"),
    happenedOn: date("happened_on").notNull(),
    kind: text("kind").$type<NoteKind>().notNull().default("NOTE"),
    body: text("body").notNull(),
    byId: uuid("by_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("university_notes_uni_idx").on(t.universityId, t.happenedOn)],
);

/**
 * A cohort: the opportunity on a university account, like a deal in a CRM. One hiring cycle's intake from that campus
 * (e.g. "SDE, Jan 2027"), with a stage, a target number of hires and a probability. Targets roll up into the number
 * we're hiring for: per role, per cycle and per university. How far it got (candidates, offers, hires) is worked out
 * from the applications tagged with it.
 */
export const cohorts = hire.table(
  "cohorts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    universityId: uuid("university_id")
      .notNull()
      .references(() => universities.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** The hiring cycle it belongs to, e.g. "2027 placements". Targets are totalled per cycle. */
    cycle: text("cycle").notNull(),
    trackId: uuid("track_id").references(() => tracks.id),
    /** The role its hires fill. */
    roleId: uuid("role_id").references(() => roles.id),
    stage: text("stage").$type<CohortStage>().notNull().default("IDENTIFIED"),
    /** How many we aim to hire from it. */
    target: integer("target").notNull(),
    /** 0-100. Defaults from the stage; can be set by hand. */
    probability: integer("probability").notNull(),
    mode: text("mode").$type<DriveMode>().notNull().default("ON_CAMPUS"),
    /** When the drive or assessment happens on campus. */
    driveOn: date("drive_on"),
    /** When the hires are expected to join (usually the Academy start). */
    joinBy: date("join_by"),
    ownerId: uuid("owner_id"),
    registered: integer("registered"),
    appeared: integer("appeared"),
    nextStep: text("next_step"),
    nextStepOn: date("next_step_on"),
    closedOn: date("closed_on"),
    lostReason: text("lost_reason"),
    notes: text("notes"),
    createdById: uuid("created_by_id"),
    ...timestamps,
  },
  (t) => [index("cohorts_uni_idx").on(t.universityId), index("cohorts_stage_idx").on(t.stage), index("cohorts_cycle_idx").on(t.cycle), index("cohorts_role_idx").on(t.roleId)],
);

// ── Roles, candidates, applications ─────────────────────────────────────

/** A role AntBox hires for: an intern intake or an internal position. */
export const roles = hire.table(
  "roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    kind: text("kind").$type<RoleKind>().notNull(),
    title: text("title").notNull(),
    trackId: uuid("track_id").references(() => tracks.id),
    employmentType: text("employment_type").$type<EmploymentType>().notNull(),
    headcount: integer("headcount").notNull().default(1),
    cohort: text("cohort"),
    location: text("location"),
    workMode: text("work_mode"),
    description: text("description"),
    hiringManagerId: uuid("hiring_manager_id"),
    recruiterId: uuid("recruiter_id"),
    status: text("status").$type<RoleStatus>().notNull().default("OPEN"),
    openedOn: date("opened_on").notNull(),
    targetDate: date("target_date"),
    /** Stipend (interns) or monthly CTC (full time) band in whole rupees a month. Offers above it need approval. */
    payMin: integer("pay_min"),
    payMax: integer("pay_max"),
    /** The rounds a candidate goes through, in order, after screening. */
    rounds: jsonb("rounds").$type<{ kind: InterviewKind; name: string }[]>().notNull(),
    /** Shown in AntBox People so employees can refer people for it. */
    referralsOpen: boolean("referrals_open").notNull().default(false),
    /** Headcount is the sum of the targets of its cohorts (intern intakes fed by campuses). */
    headcountFromCohorts: boolean("headcount_from_cohorts").notNull().default(false),
    /** The Finance budget line (scenario hire id) this role is paid from. */
    budgetLineId: text("budget_line_id"),
    /** The Trail client request this intake is meant to cover (its code, e.g. KUT-R06). */
    demandCode: text("demand_code"),
    closedReason: text("closed_reason"),
    createdById: uuid("created_by_id"),
    ...timestamps,
  },
  (t) => [index("roles_status_idx").on(t.status), index("roles_hm_idx").on(t.hiringManagerId)],
);

/** Everyone AntBox has considered. One record per person: applications link them to roles. */
export const candidates = hire.table(
  "candidates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    fullName: text("full_name").notNull(),
    /** Lower-cased. */
    email: text("email"),
    /** Digits with country code, e.g. +919876543210. */
    mobile: text("mobile"),
    city: text("city"),
    linkedinUrl: text("linkedin_url"),
    githubUrl: text("github_url"),
    /** Proof of Work: portfolio, projects, writing, a deployed app. */
    portfolioUrl: text("portfolio_url"),
    universityId: uuid("university_id").references(() => universities.id),
    /** Free text when the university isn't one we track. */
    collegeName: text("college_name"),
    degree: text("degree"),
    branch: text("branch"),
    gradYear: integer("grad_year"),
    currentRole: text("current_role"),
    source: text("source").$type<CandidateSource>().notNull(),
    sourceDetail: text("source_detail"),
    /** The cohort (campus opportunity) they came through. */
    cohortId: uuid("cohort_id").references(() => cohorts.id),
    /** People referral they came from and the employee who referred them. */
    referralId: uuid("referral_id"),
    referrerId: uuid("referrer_id"),
    /** People employee id: set for internal moves, and once hired. */
    employeeId: uuid("employee_id"),
    ownerId: uuid("owner_id"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    consentHow: text("consent_how"),
    /** Personal data is erased after this date unless they're hired (DPDP). */
    retainUntil: date("retain_until"),
    erasedAt: timestamp("erased_at", { withTimezone: true }),
    /** CV in Vercel Blob (private). The database holds only the key. */
    cvKey: text("cv_key"),
    cvName: text("cv_name"),
    cvMime: text("cv_mime"),
    cvSize: integer("cv_size"),
    /** A referral's CV stays in People; Hire streams it through People's file view. */
    peopleCvFileId: uuid("people_cv_file_id"),
    notes: text("notes"),
    createdById: uuid("created_by_id"),
    ...timestamps,
  },
  (t) => [
    index("candidates_email_idx").on(t.email),
    index("candidates_mobile_idx").on(t.mobile),
    index("candidates_uni_idx").on(t.universityId),
    index("candidates_referral_idx").on(t.referralId),
  ],
);

/** A candidate on a role. Its stage is where they are for that role. */
export const applications = hire.table(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => candidates.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id),
    cohortId: uuid("cohort_id").references(() => cohorts.id),
    stage: text("stage").$type<ApplicationStage>().notNull().default("APPLIED"),
    stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }).notNull().defaultNow(),
    /** The stage they reached before ending (for funnels). */
    furthestStage: text("furthest_stage").$type<ApplicationStage>().notNull().default("APPLIED"),
    rejectReason: text("reject_reason"),
    rejectNote: text("reject_note"),
    /** WITHDRAWN: who pulled out. */
    withdrawnBy: text("withdrawn_by").$type<"US" | "THEM">(),
    ownerId: uuid("owner_id"),
    hiredAt: timestamp("hired_at", { withTimezone: true }),
    /** Logged override of a guard rail (e.g. decision before all feedback is in). */
    overrideReason: text("override_reason"),
    createdById: uuid("created_by_id"),
    ...timestamps,
  },
  (t) => [
    index("applications_role_idx").on(t.roleId, t.stage),
    index("applications_candidate_idx").on(t.candidateId),
    index("applications_cohort_idx").on(t.cohortId),
    // One open application per person per role.
    uniqueIndex("applications_one_open_idx")
      .on(t.candidateId, t.roleId)
      .where(sql`stage not in ('REJECTED', 'WITHDRAWN')`),
  ],
);

/** Stage history, for time-in-stage and the funnel. */
export const stageEvents = hire.table(
  "stage_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    fromStage: text("from_stage").$type<ApplicationStage>(),
    toStage: text("to_stage").$type<ApplicationStage>().notNull(),
    note: text("note"),
    byId: uuid("by_id"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("stage_events_app_idx").on(t.applicationId, t.at)],
);

// ── Interviews and feedback ─────────────────────────────────────────────

export const interviews = hire.table(
  "interviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    kind: text("kind").$type<InterviewKind>().notNull(),
    name: text("name").notNull(),
    status: text("status").$type<InterviewStatus>().notNull().default("SCHEDULED"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    durationMins: integer("duration_mins").notNull().default(45),
    meetingUrl: text("meeting_url"),
    /** Assignments (Proof of Work): the brief, when it's due, and what they sent. */
    briefUrl: text("brief_url"),
    dueOn: date("due_on"),
    submissionUrl: text("submission_url"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    createdById: uuid("created_by_id"),
    ...timestamps,
  },
  (t) => [index("interviews_app_idx").on(t.applicationId), index("interviews_when_idx").on(t.scheduledAt)],
);

export const interviewPanel = hire.table(
  "interview_panel",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    interviewId: uuid("interview_id")
      .notNull()
      .references(() => interviews.id, { onDelete: "cascade" }),
    interviewerId: uuid("interviewer_id").notNull(),
  },
  (t) => [uniqueIndex("interview_panel_one_idx").on(t.interviewId, t.interviewerId), index("interview_panel_person_idx").on(t.interviewerId)],
);

/** One interviewer's scorecard for one round. Independent: you see others' only after submitting yours. */
export const feedback = hire.table(
  "feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    interviewId: uuid("interview_id")
      .notNull()
      .references(() => interviews.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").notNull(),
    /** Points from the round's scorecard, each 1 (no evidence) to 4 (strong evidence). */
    scores: jsonb("scores").$type<Record<string, number>>().notNull(),
    overall: text("overall").$type<Overall>().notNull(),
    strengths: text("strengths"),
    concerns: text("concerns"),
    notes: text("notes"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("feedback_one_idx").on(t.interviewId, t.authorId), index("feedback_author_idx").on(t.authorId)],
);

// ── Offers ──────────────────────────────────────────────────────────────

export const offers = hire.table(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    status: text("status").$type<OfferStatus>().notNull().default("DRAFT"),
    /** Whole rupees a month: stipend for interns, monthly CTC for full time. */
    monthlyPay: integer("monthly_pay").notNull(),
    joiningDate: date("joining_date").notNull(),
    /** Interns: when the internship ends. */
    endDate: date("end_date"),
    /** Why it needs an admin's approval (empty = it doesn't). */
    approvalReasons: text("approval_reasons").array().notNull().default(sql`'{}'::text[]`),
    approvedById: uuid("approved_by_id"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    declineReason: text("decline_reason"),
    letterUrl: text("letter_url"),
    notes: text("notes"),
    /** The People employee created when it was accepted. */
    employeeId: uuid("employee_id"),
    employeeCode: text("employee_code"),
    createdById: uuid("created_by_id"),
    ...timestamps,
  },
  (t) => [
    index("offers_app_idx").on(t.applicationId),
    index("offers_status_idx").on(t.status),
    // One live offer per application, even when two people draft at once.
    uniqueIndex("offers_one_live_idx")
      .on(t.applicationId)
      .where(sql`status in ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT')`),
  ],
);

// ── Referrals from People ───────────────────────────────────────────────

/** What Hire decided about each People referral, and the last status it sent back. */
export const referralIntake = hire.table("referral_intake", {
  referralId: uuid("referral_id").primaryKey(),
  decision: text("decision").$type<"TAKEN_IN" | "DECLINED" | "DUPLICATE">().notNull(),
  candidateId: uuid("candidate_id").references(() => candidates.id, { onDelete: "set null" }),
  reason: text("reason"),
  lastStatusSent: text("last_status_sent"),
  decidedById: uuid("decided_by_id"),
  decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
});
