"use server";

import { revalidatePath } from "next/cache";
import { requireCapability } from "@/lib/session";
import type { ActionResult } from "@/components/action-form";
import { HireError } from "@/server/errors";
import { createCandidate, eraseCandidate, updateCandidate } from "@/server/candidates";
import { addToRole } from "@/server/pipeline";

const FIELDS = ["fullName", "email", "mobile", "city", "linkedinUrl", "githubUrl", "portfolioUrl", "universityId", "collegeName", "degree", "branch", "gradYear", "currentRole", "source", "sourceDetail", "cohortId", "ownerId", "tags", "notes", "consent", "consentHow"];
const read = (fd: FormData) => Object.fromEntries(FIELDS.map((k) => [k, fd.get(k) ?? undefined]));
const fileOf = (fd: FormData) => {
  const f = fd.get("cv");
  return f instanceof File && f.size ? f : null;
};

function fail(e: unknown): ActionResult {
  if (e instanceof HireError) return { message: e.message, fieldErrors: e.fieldErrors };
  throw e;
}

export async function createCandidateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("candidates.edit");
  const roleId = String(fd.get("roleId") ?? "");
  try {
    const row = await createCandidate(user, read(fd), fileOf(fd));
    let appId: string | null = null;
    if (roleId) {
      const app = await addToRole(user, row.id, roleId, { cohortId: String(fd.get("cohortId") ?? "") || null }).catch((e) => {
        if (e instanceof HireError) return null;
        throw e;
      });
      appId = app?.id ?? null;
    }
    revalidatePath("/candidates");
    return { ok: true, message: `Added ${row.code}`, redirectTo: appId ? `/applications/${appId}` : `/candidates/${row.id}` };
  } catch (e) {
    return fail(e);
  }
}

export async function updateCandidateAction(id: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("candidates.edit");
  try {
    await updateCandidate(user, id, read(fd), fileOf(fd));
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/candidates/${id}`);
  return { ok: true, message: "Saved" };
}

export async function addToRoleAction(candidateId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("pipeline.edit");
  const roleId = String(fd.get("roleId") ?? "");
  if (!roleId) return { message: "Pick a role.", fieldErrors: { roleId: "Pick a role." } };
  try {
    const app = await addToRole(user, candidateId, roleId);
    revalidatePath(`/candidates/${candidateId}`);
    return { ok: true, message: `Added (${app.code})`, redirectTo: `/applications/${app.id}` };
  } catch (e) {
    return fail(e);
  }
}

export async function eraseCandidateAction(id: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("candidates.edit");
  if (fd.get("confirm") !== "ERASE") return { message: "Type ERASE to confirm.", fieldErrors: { confirm: "Type ERASE." } };
  try {
    await eraseCandidate(user, id, String(fd.get("reason") ?? ""));
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/candidates/${id}`);
  revalidatePath("/candidates");
  return { ok: true, message: "Erased" };
}
