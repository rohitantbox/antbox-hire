import "server-only";
import { cache } from "react";
import { forbidden, redirect } from "next/navigation";
import { auth } from "@/auth";
import { findActiveEmployee, hirePermissionsOf } from "@/server/people";
import { can, type Capability, type Viewer } from "./permissions";

export type CurrentUser = Viewer & { name: string; email: string; employeeCode: string; photoUrl: string | null };

/**
 * The signed-in person, re-read from People on every request, so a removed permission or an exit
 * in People takes effect immediately rather than when the cookie expires.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const id = session?.employeeId;
  if (!id) return null;
  const emp = await findActiveEmployee({ id });
  if (!emp) return null;
  const permissions = await hirePermissionsOf(emp.id);
  if (!permissions.size) return null;
  return {
    id: emp.id,
    permissions,
    name: emp.preferredName || emp.fullName,
    email: emp.workEmail,
    employeeCode: emp.employeeCode,
    photoUrl: emp.photoUrl,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireCapability(capability: Capability): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user, capability)) forbidden();
  return user;
}
