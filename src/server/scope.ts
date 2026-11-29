import "server-only";
import { cache } from "react";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { roles } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";

/**
 * Which roles a person can see. null = all of them (recruiters, campus, admins). A hiring manager sees the roles
 * they manage or recruit for. Anyone else sees none (interviewers work only from their interviews).
 */
export const visibleRoleIds = cache(async (viewer: Viewer): Promise<string[] | null> => {
  if (can(viewer, "pipeline.all")) return null;
  if (!can(viewer, "pipeline.view")) return [];
  const rows = await db
    .select({ id: roles.id })
    .from(roles)
    .where(or(eq(roles.hiringManagerId, viewer.id), eq(roles.recruiterId, viewer.id)));
  return rows.map((r) => r.id);
});

export async function canSeeRole(viewer: Viewer, roleId: string) {
  const ids = await visibleRoleIds(viewer);
  return ids === null || ids.includes(roleId);
}
