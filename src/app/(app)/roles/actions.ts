"use server";

import { revalidatePath } from "next/cache";
import { requireCapability } from "@/lib/session";
import type { ActionResult } from "@/components/action-form";
import { HireError } from "@/server/errors";
import { createRole, updateRole } from "@/server/roles";
import { addToRole } from "@/server/pipeline";

const FIELDS = ["kind", "title", "trackId", "employmentType", "headcount", "cohort", "location", "workMode", "description", "hiringManagerId", "recruiterId", "status", "targetDate", "payMin", "payMax", "rounds", "referralsOpen", "headcountFromCohorts", "budgetLineId", "demandCode", "closedReason"];
const read = (fd: FormData) => Object.fromEntries(FIELDS.map((k) => [k, fd.get(k) ?? undefined]));

function fail(e: unknown): ActionResult {
  if (e instanceof HireError) return { message: e.message, fieldErrors: e.fieldErrors };
  throw e;
}

export async function createRoleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("roles.edit");
  try {
    const r = await createRole(user, read(fd));
    revalidatePath("/roles");
    return { ok: true, message: `Opened ${r.code}`, redirectTo: `/roles/${r.id}` };
  } catch (e) {
    return fail(e);
  }
}

export async function updateRoleAction(id: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("roles.edit");
  try {
    await updateRole(user, id, read(fd));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/roles");
  revalidatePath(`/roles/${id}`);
  return { ok: true, message: "Saved" };
}

/** Put an existing candidate on this role. */
export async function addExistingAction(roleId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("pipeline.edit");
  const candidateId = String(fd.get("candidateId") ?? "");
  if (!candidateId) return { message: "Pick someone.", fieldErrors: { candidateId: "Pick someone." } };
  try {
    const app = await addToRole(user, candidateId, roleId);
    revalidatePath(`/roles/${roleId}`);
    return { ok: true, message: `Added (${app.code})`, redirectTo: `/applications/${app.id}` };
  } catch (e) {
    return fail(e);
  }
}
