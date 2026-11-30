/**
 * Hire permissions. Granted in AntBox People (Settings → Roles & access) and read through `hire_access_v`.
 * People's own roles (Admin, HR…) never imply any of them.
 */
export const HIRE_PERMISSIONS = {
  "hire.admin": "Hire admin: everything, settings, approving offers, overriding rules",
  "hire.recruiter": "Recruiter: roles, candidates, pipeline, offers and referrals",
  "hire.campus": "University relations: universities, campus drives and campus candidates",
  "hire.hiring_manager": "Hiring manager: their own roles and the people on them",
  "hire.interviewer": "Interviewer: only interviews they're on, and their feedback",
} as const;

export type HirePermission = keyof typeof HIRE_PERMISSIONS;

export const isHirePermission = (p: string): p is HirePermission => p in HIRE_PERMISSIONS;

/** What a person can do in Hire. Capabilities are derived from permissions here and nowhere else. */
export type Capability =
  | "settings.manage"
  | "offers.approve"
  /** Override a guard rail (decide before feedback is in) with a logged reason. */
  | "rules.override"
  | "roles.edit"
  /** Every role and candidate. Without it, a hiring manager sees only their own roles, and university relations only intern roles and campus candidates. */
  | "pipeline.all"
  | "pipeline.view"
  | "pipeline.edit"
  | "candidates.edit"
  | "offers.view"
  | "offers.edit"
  | "referrals.triage"
  | "universities.view"
  | "universities.edit"
  | "insights.view"
  | "interviews.own";

const CAPABILITIES: Record<HirePermission, readonly Capability[]> = {
  "hire.admin": [
    "settings.manage",
    "offers.approve",
    "rules.override",
    "roles.edit",
    "pipeline.all",
    "pipeline.view",
    "pipeline.edit",
    "candidates.edit",
    "offers.view",
    "offers.edit",
    "referrals.triage",
    "universities.view",
    "universities.edit",
    "insights.view",
    "interviews.own",
  ],
  "hire.recruiter": [
    "roles.edit",
    "pipeline.all",
    "pipeline.view",
    "pipeline.edit",
    "candidates.edit",
    "offers.view",
    "offers.edit",
    "referrals.triage",
    "universities.view",
    "insights.view",
    "interviews.own",
  ],
  // Campus work only: intern roles and the candidates who came through universities (see server/scope.ts).
  "hire.campus": ["pipeline.view", "pipeline.edit", "candidates.edit", "universities.view", "universities.edit", "insights.view", "interviews.own"],
  "hire.hiring_manager": ["pipeline.view", "pipeline.edit", "offers.view", "insights.view", "interviews.own"],
  "hire.interviewer": ["interviews.own"],
};

export type Viewer = { id: string; permissions: ReadonlySet<HirePermission> };

export function can(viewer: Pick<Viewer, "permissions">, capability: Capability): boolean {
  for (const p of viewer.permissions) if (CAPABILITIES[p].includes(capability)) return true;
  return false;
}

/** Anyone with at least one Hire permission may sign in. */
export const hasHireAccess = (permissions: Iterable<string>) => [...permissions].some(isHirePermission);

export const ROLE_LABEL: [HirePermission, string][] = [
  ["hire.admin", "Hire admin"],
  ["hire.recruiter", "Recruiter"],
  ["hire.campus", "University relations"],
  ["hire.hiring_manager", "Hiring manager"],
  ["hire.interviewer", "Interviewer"],
];
