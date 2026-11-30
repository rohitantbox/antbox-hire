import "server-only";
import { cache } from "react";
import { eq, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { candidates, roles } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";

/**
 * Which roles a person can see. null = all of them (recruiters, admins). A hiring manager sees the roles they manage or
 * recruit for; university relations sees intern roles. Anyone else sees none (interviewers work from their interviews).
 */
export const visibleRoleIds = cache(async (viewer: Viewer): Promise<string[] | null> => {
  if (can(viewer, "pipeline.all")) return null;
  if (!can(viewer, "pipeline.view")) return [];
  const rows = await db
    .select({ id: roles.id })
    .from(roles)
    .where(or(eq(roles.hiringManagerId, viewer.id), eq(roles.recruiterId, viewer.id), viewer.permissions.has("hire.campus") ? eq(roles.kind, "INTERN") : undefined));
  return rows.map((r) => r.id);
});

export async function canSeeRole(viewer: Viewer, roleId: string) {
  const ids = await visibleRoleIds(viewer);
  return ids === null || ids.includes(roleId);
}

/**
 * Which candidates a person can see, beyond those on their visible roles: university relations also sees everyone who
 * came through a university or cohort, and people they added themselves. null = everyone.
 */
export async function candidateScope(viewer: Viewer): Promise<SQL | null> {
  const ids = await visibleRoleIds(viewer);
  if (ids === null) return null;
  const onRoles = ids.length ? sql`exists (select 1 from hire.applications a where a.candidate_id = ${candidates.id} and a.role_id in ${ids})` : sql`false`;
  if (!viewer.permissions.has("hire.campus")) return onRoles;
  return or(onRoles, isNotNull(candidates.universityId), isNotNull(candidates.cohortId), eq(candidates.createdById, viewer.id))!;
}
