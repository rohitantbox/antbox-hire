"use server";

import { revalidatePath } from "next/cache";
import { requireCapability } from "@/lib/session";
import type { ActionResult } from "@/components/action-form";
import { HireError } from "@/server/errors";
import { createUniversity, logNote, removeContact, saveContact, setUniversityStage, updateUniversity } from "@/server/universities";
import { createCohort, moveCohort, updateCohort } from "@/server/cohorts";

const all = (fd: FormData) => Object.fromEntries(fd.entries());
function fail(e: unknown): ActionResult {
  if (e instanceof HireError) return { message: e.message, fieldErrors: e.fieldErrors };
  throw e;
}
async function run(id: string | null, fn: () => Promise<unknown>, message = "Saved"): Promise<ActionResult> {
  try {
    await fn();
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/universities");
  if (id) revalidatePath(`/universities/${id}`);
  return { ok: true, message };
}

export async function createUniversityAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("universities.edit");
  try {
    const u = await createUniversity(user, all(fd));
    revalidatePath("/universities");
    return { ok: true, message: `Added ${u.code}`, redirectTo: `/universities/${u.id}` };
  } catch (e) {
    return fail(e);
  }
}

export async function updateUniversityAction(id: string, _p: ActionResult, fd: FormData) {
  const user = await requireCapability("universities.edit");
  return run(id, () => updateUniversity(user, id, all(fd)));
}
export async function stageAction(id: string, stage: string) {
  const user = await requireCapability("universities.edit");
  return run(id, () => setUniversityStage(user, id, stage), "Moved");
}
export async function contactAction(id: string, contactId: string | null, _p: ActionResult, fd: FormData) {
  const user = await requireCapability("universities.edit");
  return run(id, () => saveContact(user, id, all(fd), contactId ?? undefined));
}
export async function removeContactAction(id: string, contactId: string) {
  const user = await requireCapability("universities.edit");
  return run(id, () => removeContact(user, id, contactId), "Removed");
}
export async function noteAction(id: string, _p: ActionResult, fd: FormData) {
  const user = await requireCapability("universities.edit");
  const r = await run(id, () => logNote(user, id, all(fd)), "Logged");
  const cohortId = String(fd.get("cohortId") ?? "");
  if (cohortId) revalidatePath(`/cohorts/${cohortId}`);
  return r;
}
/** New cohort on an account: opens its page. */
export async function createCohortAction(universityId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("universities.edit");
  try {
    const c = await createCohort(user, universityId, all(fd));
    revalidatePath("/universities");
    revalidatePath("/cohorts");
    return { ok: true, message: `Added ${c.code}`, redirectTo: `/cohorts/${c.id}` };
  } catch (e) {
    return fail(e);
  }
}

export async function updateCohortAction(universityId: string, cohortId: string, _p: ActionResult, fd: FormData) {
  const user = await requireCapability("universities.edit");
  const r = await run(universityId, () => updateCohort(user, cohortId, all(fd)));
  revalidatePath(`/cohorts/${cohortId}`);
  revalidatePath("/cohorts");
  return r;
}

export async function moveCohortAction(universityId: string, cohortId: string, to: string) {
  const user = await requireCapability("universities.edit");
  const r = await run(universityId, () => moveCohort(user, cohortId, to), "Moved");
  revalidatePath(`/cohorts/${cohortId}`);
  revalidatePath("/cohorts");
  return r;
}

export async function loseCohortAction(universityId: string, cohortId: string, _p: ActionResult, fd: FormData) {
  const user = await requireCapability("universities.edit");
  const r = await run(universityId, () => moveCohort(user, cohortId, "LOST", fd.get("lostReason")), "Closed as lost");
  revalidatePath(`/cohorts/${cohortId}`);
  revalidatePath("/cohorts");
  return r;
}
