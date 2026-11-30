import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { applications, cohorts, offers, roles, tracks } from "@/db/schema";
import { headcountFromCohorts } from "@/lib/rules";
import { budgetV, demandV } from "@/db/views";
import { can, type Viewer } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import {
  DEFAULT_ROUNDS,
  EMPLOYMENT_TYPES,
  INTERVIEW_KINDS,
  is,
  LIVE_ROLE_STATUSES,
  ROLE_STATUSES,
  type ApplicationStage,
  type EmploymentType,
  type InterviewKind,
  type RoleKind,
  type RoleStatus,
} from "@/lib/values";
import { audit, diff } from "./audit";
import { nextCode } from "./codes";
import { HireError } from "./errors";
import { send } from "./outbox";
import { visibleRoleIds } from "./scope";
import { moveApplication } from "./pipeline";

export type RoleRow = typeof roles.$inferSelect;

const txt = (v: unknown, max = 200) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const int = (v: unknown) => {
  const s = String(v ?? "").replace(/[,₹\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : NaN;
};
const isoDate = (v: unknown) => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

/** Rounds typed one per line as "Kind: name" or just a name (taken as an interview). */
export function parseRounds(raw: unknown): { kind: InterviewKind; name: string }[] {
  const byLabel = new Map(Object.entries(INTERVIEW_KINDS).map(([k, v]) => [v.toLowerCase(), k as InterviewKind]));
  return String(raw ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((line) => {
      const m = line.match(/^([^:]+):\s*(.+)$/);
      const kind = m ? (is.interviewKind(m[1].trim().toUpperCase()) ? (m[1].trim().toUpperCase() as InterviewKind) : byLabel.get(m[1].trim().toLowerCase())) : undefined;
      return kind ? { kind, name: m![2].trim().slice(0, 60) } : { kind: "INTERVIEW" as const, name: line.slice(0, 60) };
    });
}

export const roundsText = (rounds: { kind: InterviewKind; name: string }[]) => rounds.map((r) => `${INTERVIEW_KINDS[r.kind]}: ${r.name}`).join("\n");

type RoleInput = Record<string, unknown>;

function readRole(raw: RoleInput, existing?: RoleRow) {
  const errors: Record<string, string> = {};
  const kind = (raw.kind ?? existing?.kind) as RoleKind;
  if (!is.roleKind(kind)) errors.kind = "Pick intern or internal.";
  const title = txt(raw.title, 120);
  if (!title) errors.title = "Give the role a title.";
  const employmentType = (raw.employmentType || (kind === "INTERN" ? "PAID_INTERN" : "FTE")) as EmploymentType;
  if (!is.employmentType(employmentType)) errors.employmentType = "Pick a type.";
  const headcount = int(raw.headcount) ?? 1;
  if (!Number.isInteger(headcount) || headcount < 1 || headcount > 500) errors.headcount = "Between 1 and 500.";
  const payMin = int(raw.payMin);
  const payMax = int(raw.payMax);
  if (Number.isNaN(payMin) || (payMin !== null && payMin < 0)) errors.payMin = "A whole number of rupees a month.";
  if (Number.isNaN(payMax) || (payMax !== null && payMax < 0)) errors.payMax = "A whole number of rupees a month.";
  if (payMin !== null && payMax !== null && !Number.isNaN(payMin) && !Number.isNaN(payMax) && payMax < payMin) errors.payMax = "The top of the band is below the bottom.";
  const status = (raw.status || existing?.status || "OPEN") as RoleStatus;
  if (!is.roleStatus(status)) errors.status = "Pick a status.";
  const rounds = raw.rounds === undefined ? (existing?.rounds ?? DEFAULT_ROUNDS[kind] ?? []) : parseRounds(raw.rounds);
  if (!rounds.length) errors.rounds = "Add at least one round after screening.";
  if (Object.keys(errors).length) throw new HireError("Check the highlighted fields.", errors);
  return {
    kind,
    title: title!,
    trackId: txt(raw.trackId) ?? null,
    employmentType,
    headcount,
    cohort: txt(raw.cohort, 60),
    location: txt(raw.location, 120),
    workMode: txt(raw.workMode, 20),
    description: txt(raw.description, 2000),
    hiringManagerId: txt(raw.hiringManagerId) ?? null,
    recruiterId: txt(raw.recruiterId) ?? null,
    status,
    targetDate: isoDate(raw.targetDate),
    payMin: payMin as number | null,
    payMax: payMax as number | null,
    rounds,
    referralsOpen: raw.referralsOpen === "on" || raw.referralsOpen === true,
    headcountFromCohorts: raw.headcountFromCohorts === "on" || raw.headcountFromCohorts === true,
    budgetLineId: txt(raw.budgetLineId, 100),
    demandCode: txt(raw.demandCode, 40),
  };
}

export async function createRole(viewer: Viewer & { name: string }, raw: RoleInput) {
  if (!can(viewer, "roles.edit")) throw new HireError("Only recruiters and admins open roles.");
  const v = readRole(raw);
  const row = await db.transaction(async (tx) => {
    const code = await nextCode(v.kind === "INTERN" ? "IN" : "AB", 3, tx);
    const [r] = await tx
      .insert(roles)
      .values({ ...v, code, openedOn: todayIST(), createdById: viewer.id })
      .returning();
    await audit({ actorId: viewer.id, action: "role.create", entity: "role", entityId: r.id, changes: diff(null, { code, title: v.title, kind: v.kind, headcount: v.headcount }) }, tx);
    return r;
  });
  await publishToPeople(row, viewer.name);
  return row;
}

export async function updateRole(viewer: Viewer & { name: string; email: string }, id: string, raw: RoleInput) {
  if (!can(viewer, "roles.edit")) throw new HireError("Only recruiters and admins change roles.");
  const [before] = await db.select().from(roles).where(eq(roles.id, id)).limit(1);
  if (!before) throw new HireError("That role no longer exists.");
  // Fields not on the form (hidden from this person) keep what's saved.
  for (const k of ["payMin", "payMax", "budgetLineId", "employmentType"] as const) if (raw[k] === undefined) raw = { ...raw, [k]: before[k] ?? "" };
  const v = readRole(raw, before);
  // What decides whether an offer needs approval is an admin's call: a recruiter can't widen it to slip an offer through.
  if (!can(viewer, "offers.approve") && (v.payMin !== before.payMin || v.payMax !== before.payMax || v.budgetLineId !== before.budgetLineId || v.employmentType !== before.employmentType)) {
    throw new HireError("Only a Hire admin changes a role's pay band, budget line or type.", { payMax: "Admins only." });
  }
  // A role fed by cohorts takes its headcount from their targets, not from the form.
  if (v.headcountFromCohorts) v.headcount = headcountFromCohorts(await db.select({ stage: cohorts.stage, target: cohorts.target }).from(cohorts).where(eq(cohorts.roleId, id)));
  const closing = (v.status === "FILLED" || v.status === "CLOSED") && LIVE_ROLE_STATUSES.includes(before.status);
  const row = await db.transaction(async (tx) => {
    const [r] = await tx
      .update(roles)
      .set({ ...v, closedReason: closing ? txt(raw.closedReason, 300) : v.status === "OPEN" ? null : before.closedReason })
      .where(eq(roles.id, id))
      .returning();
    await audit({ actorId: viewer.id, action: "role.update", entity: "role", entityId: id, changes: diff(before as unknown as Record<string, unknown>, v) }, tx);
    return r;
  });
  // Closing a role ends the open applications on it (we pulled out), and the referrers are told.
  if (v.status === "CLOSED" && before.status !== "CLOSED") {
    const open = await db
      .select({ id: applications.id, stage: applications.stage })
      .from(applications)
      .where(and(eq(applications.roleId, id), sql`${applications.stage} not in ('HIRED','REJECTED','WITHDRAWN')`));
    for (const a of open) {
      await moveApplication(viewer, a.id, { to: "WITHDRAWN", withdrawnBy: "US", note: `Role closed${txt(raw.closedReason, 300) ? `: ${txt(raw.closedReason, 300)}` : ""}` }).catch((e) => console.error("closing application failed", a.id, e));
    }
  }
  if (before.referralsOpen || row.referralsOpen) await publishToPeople(row, viewer.name);
  return row;
}

/**
 * Roles open for referrals show in AntBox People's "Refer someone" form. Closing a role (or turning referrals off)
 * hides it there; People never deletes it.
 */
async function publishToPeople(r: RoleRow, by: string) {
  const open = r.referralsOpen && r.status === "OPEN";
  const [track] = r.trackId ? await db.select({ name: tracks.name }).from(tracks).where(eq(tracks.id, r.trackId)).limit(1) : [];
  const body = {
    trail_opening_id: r.id,
    code: r.code,
    title: r.title,
    function: track?.name ?? null,
    department: r.kind === "INTERN" ? "Interns" : null,
    location: [r.location, r.workMode].filter(Boolean).join(" · ") || null,
    employment_type: r.employmentType,
    description: r.description?.slice(0, 1000) ?? null,
    open,
  };
  // Same content → same key, so re-saving without changes doesn't call People again.
  const key = `opening:${r.id}:${Buffer.from(JSON.stringify(body)).toString("base64url").slice(-40)}`;
  await send({ target: "PEOPLE", path: "/api/internal/openings", body, key, label: `${open ? "Show" : "Hide"} ${r.code} in People's referral form`, by });
}

export type RoleSummary = RoleRow & {
  trackName: string | null;
  counts: Partial<Record<ApplicationStage, number>>;
  active: number;
  hired: number;
  offersOut: number;
  lastActivity: Date | null;
};

export async function listRoles(viewer: Viewer, opts: { status?: "live" | "all" } = {}): Promise<RoleSummary[]> {
  const ids = await visibleRoleIds(viewer);
  if (ids && !ids.length) return [];
  const where = and(ids ? inArray(roles.id, ids) : undefined, opts.status === "all" ? undefined : inArray(roles.status, [...LIVE_ROLE_STATUSES, "DRAFT"]));
  const rows = await db
    .select({ r: roles, trackName: tracks.name })
    .from(roles)
    .leftJoin(tracks, eq(tracks.id, roles.trackId))
    .where(where)
    .orderBy(asc(sql`case ${roles.status} when 'OPEN' then 0 when 'DRAFT' then 1 when 'ON_HOLD' then 2 else 3 end`), desc(roles.openedOn));
  if (!rows.length) return [];
  const counts = await db
    .select({ roleId: applications.roleId, stage: applications.stage, n: sql<number>`count(*)::int`, last: sql<Date>`max(${applications.stageChangedAt})` })
    .from(applications)
    .where(inArray(applications.roleId, rows.map((r) => r.r.id)))
    .groupBy(applications.roleId, applications.stage);
  const out = await db
    .select({ roleId: applications.roleId, n: sql<number>`count(*)::int` })
    .from(offers)
    .innerJoin(applications, eq(applications.id, offers.applicationId))
    .where(and(inArray(applications.roleId, rows.map((r) => r.r.id)), inArray(offers.status, ["APPROVED", "SENT"])))
    .groupBy(applications.roleId);
  return rows.map(({ r, trackName }) => {
    const mine = counts.filter((c) => c.roleId === r.id);
    const c: Partial<Record<ApplicationStage, number>> = {};
    for (const m of mine) c[m.stage] = m.n;
    const last = mine.reduce<Date | null>((a, m) => (!a || (m.last && new Date(m.last) > a) ? (m.last ? new Date(m.last) : a) : a), null);
    return {
      ...r,
      trackName,
      counts: c,
      active: mine.filter((m) => !["HIRED", "REJECTED", "WITHDRAWN"].includes(m.stage)).reduce((t, m) => t + m.n, 0),
      hired: c.HIRED ?? 0,
      offersOut: out.find((o) => o.roleId === r.id)?.n ?? 0,
      lastActivity: last,
    };
  });
}

export async function getRole(viewer: Viewer, id: string) {
  const ids = await visibleRoleIds(viewer);
  if (ids && !ids.includes(id)) return null;
  const [row] = await db.select({ r: roles, trackName: tracks.name }).from(roles).leftJoin(tracks, eq(tracks.id, roles.trackId)).where(eq(roles.id, id)).limit(1);
  return row ? { ...row.r, trackName: row.trackName } : null;
}

/** Roles for pickers (add to role, campus drive). Live ones only. */
export async function rolePicker(viewer: Viewer) {
  const ids = await visibleRoleIds(viewer);
  if (ids && !ids.length) return [];
  return db
    .select({ id: roles.id, code: roles.code, title: roles.title, kind: roles.kind, rounds: roles.rounds })
    .from(roles)
    .where(and(ids ? inArray(roles.id, ids) : undefined, inArray(roles.status, LIVE_ROLE_STATUSES)))
    .orderBy(roles.code);
}

// ── Finance and Trail, read through their views ─────────────────────────

/** The budget scenario's hiring lines. Empty when Finance hasn't shared the view yet. */
export async function budgetLines() {
  try {
    return await db.select().from(budgetV).orderBy(budgetV.startMonth, budgetV.role);
  } catch {
    return [];
  }
}

/** Open client requests and projected demand from Trail. Empty when Trail hasn't shared the view yet. */
export async function demand() {
  try {
    return await db.select().from(demandV).orderBy(sql`${demandV.neededBy} nulls last`, demandV.clientName);
  } catch {
    return [];
  }
}

export const roleLabel = (r: { code: string; title: string }) => `${r.code} · ${r.title}`;
export { EMPLOYMENT_TYPES, ROLE_STATUSES };
