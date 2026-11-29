"use server";

import { revalidatePath } from "next/cache";
import { requireCapability } from "@/lib/session";
import type { ActionResult } from "@/components/action-form";
import { HireError } from "@/server/errors";
import { createUniversity, logNote, removeContact, saveContact, saveDrive, setUniversityStage, updateUniversity } from "@/server/universities";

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
  return run(id, () => logNote(user, id, all(fd)), "Logged");
}
export async function driveAction(id: string, driveId: string | null, _p: ActionResult, fd: FormData) {
  const user = await requireCapability("universities.edit");
  return run(id, () => saveDrive(user, id, all(fd), driveId ?? undefined));
}
