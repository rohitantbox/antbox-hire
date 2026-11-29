"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "@/components/action-form";
import { HireError } from "@/server/errors";
import { submitFeedback } from "@/server/pipeline";

export async function feedbackAction(interviewId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await submitFeedback(user, interviewId, Object.fromEntries(fd.entries()));
  } catch (e) {
    if (e instanceof HireError) return { message: e.message, fieldErrors: e.fieldErrors };
    throw e;
  }
  revalidatePath(`/interviews/${interviewId}`);
  revalidatePath("/interviews");
  revalidatePath("/");
  return { ok: true, message: "Scorecard saved" };
}
