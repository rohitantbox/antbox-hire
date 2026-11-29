import { boolean, date, integer, pgView, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Read-only views other apps own and grant to Hire's role. `.existing()` means Hire's migrations never create or
 * change them. Definitions: People `drizzle/0031_hire_views.sql`, Trail `drizzle/0014_hire_demand_view.sql`,
 * Finance `drizzle/00xx_hire_budget_view.sql`.
 */

// ── AntBox People ───────────────────────────────────────────────────────

/** Employees: who someone is, nothing personal beyond contact details used for duplicate checks. */
export const peopleV = pgView("hire_people_v", {
  id: uuid("id").notNull(),
  employeeCode: text("employee_code").notNull(),
  fullName: text("full_name").notNull(),
  preferredName: text("preferred_name"),
  workEmail: text("work_email").notNull(),
  personalEmail: text("personal_email"),
  mobile: text("mobile"),
  type: text("type").$type<"FTE" | "PAID_INTERN" | "UNPAID_INTERN" | "CONSULTANT">().notNull(),
  status: text("status").$type<"ONBOARDING" | "ACTIVE" | "ON_NOTICE" | "EXITED">().notNull(),
  designation: text("designation"),
  department: text("department"),
  managerId: uuid("manager_id"),
  joiningDate: date("joining_date"),
  lastWorkingDay: date("last_working_day"),
  rehireEligible: boolean("rehire_eligible"),
  photoUrl: text("photo_url"),
}).existing();

/** Hire permissions granted in People (Settings → Roles & access). */
export const accessV = pgView("hire_access_v", {
  employeeId: uuid("employee_id").notNull(),
  permission: text("permission").notNull(),
}).existing();

/** Referrals employees made in People. No other employee data. */
export const referralsV = pgView("hire_referrals_v", {
  referralId: uuid("referral_id").notNull(),
  referrerId: uuid("referrer_id").notNull(),
  referrerEmployeeCode: text("referrer_employee_code"),
  /** People stores the id of the role it was referred for here (named for Trail, which used it first). */
  openingRef: text("trail_opening_id"),
  candidateName: text("candidate_name").notNull(),
  candidateEmail: text("candidate_email"),
  candidateMobile: text("candidate_mobile"),
  candidateLinkedinUrl: text("candidate_linkedin_url"),
  candidateCurrentRole: text("candidate_current_role"),
  howTheyKnow: text("how_they_know"),
  note: text("note"),
  cvFileId: uuid("cv_file_id"),
  consentConfirmedAt: timestamp("consent_confirmed_at", { withTimezone: true }),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
}).existing();

/** Referral CVs only. */
export const referralFilesV = pgView("hire_referral_files_v", {
  id: uuid("id").notNull(),
  referralId: uuid("referral_id").notNull(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size"),
}).existing();

// ── AntBox Trail ────────────────────────────────────────────────────────

/** Open client requests and projected demand: the interns the bench has to cover. */
export const demandV = pgView("hire_demand_v", {
  code: text("code").notNull(),
  clientName: text("client_name").notNull(),
  functionName: text("function_name").notNull(),
  forecast: boolean("forecast").notNull(),
  confidence: integer("confidence"),
  stillNeeded: integer("still_needed").notNull(),
  neededBy: date("needed_by"),
}).existing();

// ── AntBox Finance ──────────────────────────────────────────────────────

/** Hiring lines in the scenario marked as the budget. Money in whole rupees a month per head. */
export const budgetV = pgView("hire_budget_v", {
  lineId: text("line_id").notNull(),
  role: text("role").notNull(),
  headcount: integer("headcount").notNull(),
  monthlyCost: integer("monthly_cost").notNull(),
  startMonth: text("start_month").notNull(),
  endMonth: text("end_month"),
  scenarioName: text("scenario_name").notNull(),
}).existing();
