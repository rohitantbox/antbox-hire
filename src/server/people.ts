import "server-only";
import { asc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { accessV, peopleV } from "@/db/views";
import { isHirePermission, type HirePermission } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import { phoneKey } from "@/lib/rules";

/** Active (not exited, not past their last day) People employee by id or work email. */
export async function findActiveEmployee(where: { id: string } | { email: string }) {
  const [emp] = await db
    .select({
      id: peopleV.id,
      status: peopleV.status,
      fullName: peopleV.fullName,
      preferredName: peopleV.preferredName,
      workEmail: peopleV.workEmail,
      employeeCode: peopleV.employeeCode,
      photoUrl: peopleV.photoUrl,
      lastWorkingDay: peopleV.lastWorkingDay,
    })
    .from(peopleV)
    .where("id" in where ? eq(peopleV.id, where.id) : eq(sql`lower(${peopleV.workEmail})`, where.email.toLowerCase()))
    .limit(1);
  if (!emp || emp.status === "EXITED") return null;
  if (emp.status === "ON_NOTICE" && emp.lastWorkingDay && emp.lastWorkingDay < todayIST()) return null;
  return emp;
}

export async function hirePermissionsOf(employeeId: string): Promise<Set<HirePermission>> {
  const rows = await db.select({ permission: accessV.permission }).from(accessV).where(eq(accessV.employeeId, employeeId));
  return new Set(rows.map((r) => r.permission).filter(isHirePermission));
}

const nameSql = sql<string>`coalesce(${peopleV.preferredName}, ${peopleV.fullName})`;

export type Person = { id: string; name: string; employeeCode: string; type: string; email: string; photoUrl: string | null };

/** Active AntBox people for owner, hiring manager and interviewer pickers. */
export async function listActivePeople(): Promise<Person[]> {
  return db
    .select({ id: peopleV.id, name: nameSql, employeeCode: peopleV.employeeCode, type: peopleV.type, email: peopleV.workEmail, photoUrl: peopleV.photoUrl })
    .from(peopleV)
    .where(sql`${peopleV.status} <> 'EXITED'`)
    .orderBy(asc(nameSql));
}

/** Names for a set of employee ids (exited people included, so history still reads). */
export async function namesOf(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const want = [...new Set(ids.filter((x): x is string => !!x))];
  if (!want.length) return new Map();
  const rows = await db.select({ id: peopleV.id, name: nameSql }).from(peopleV).where(inArray(peopleV.id, want));
  return new Map(rows.map((r) => [r.id, r.name]));
}

/** Everyone who holds any Hire permission, with what they hold. */
export async function hireTeam() {
  const rows = await db
    .select({ id: peopleV.id, name: nameSql, email: peopleV.workEmail, status: peopleV.status, photoUrl: peopleV.photoUrl, permission: accessV.permission })
    .from(accessV)
    .innerJoin(peopleV, eq(peopleV.id, accessV.employeeId));
  const out = new Map<string, { id: string; name: string; email: string; status: string; photoUrl: string | null; permissions: HirePermission[] }>();
  for (const r of rows) {
    if (!isHirePermission(r.permission)) continue;
    const p = out.get(r.id) ?? { id: r.id, name: r.name, email: r.email, status: r.status, photoUrl: r.photoUrl, permissions: [] };
    p.permissions.push(r.permission);
    out.set(r.id, p);
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** People employees matching an email or mobile: for the duplicate check (is this already one of us?). */
export async function employeesMatching(email: string | null, mobile: string | null) {
  const conds = [];
  if (email) conds.push(eq(sql`lower(${peopleV.workEmail})`, email), eq(sql`lower(${peopleV.personalEmail})`, email));
  // Employee numbers are stored loosely, so only the last ten digits are compared.
  const key = phoneKey(mobile);
  if (key) conds.push(eq(sql`right(regexp_replace(coalesce(${peopleV.mobile}, ''), '[^0-9]', '', 'g'), 10)`, key));
  if (!conds.length) return [];
  return db
    .select({ id: peopleV.id, name: nameSql, employeeCode: peopleV.employeeCode, status: peopleV.status, rehireEligible: peopleV.rehireEligible })
    .from(peopleV)
    .where(or(...conds))
    .limit(5);
}
