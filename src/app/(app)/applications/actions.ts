"use server";

import { revalidatePath } from "next/cache";
import { requireCapability, requireUser } from "@/lib/session";
import type { ActionResult } from "@/components/action-form";
import { HireError } from "@/server/errors";
import { draftOffer, moveApplication, offerAction, scheduleInterview, updateInterview } from "@/server/pipeline";

function fail(e: unknown): ActionResult {
  if (e instanceof HireError) return { message: e.message, fieldErrors: e.fieldErrors };
  throw e;
}

function refresh(appId: string) {
  revalidatePath(`/applications/${appId}`);
  revalidatePath("/roles", "layout");
  revalidatePath("/");
}

export async function moveAction(appId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("pipeline.edit");
  try {
    await moveApplication(user, appId, { to: fd.get("to"), note: fd.get("note"), rejectReason: fd.get("rejectReason"), withdrawnBy: fd.get("withdrawnBy"), override: fd.get("override") });
  } catch (e) {
    return fail(e);
  }
  refresh(appId);
  return { ok: true, message: "Moved" };
}

/** One-click "next stage" (no note). Returns a message instead of throwing so the button can show it. */
export async function nextStageAction(appId: string, to: string): Promise<{ ok?: boolean; message?: string }> {
  const user = await requireCapability("pipeline.edit");
  try {
    await moveApplication(user, appId, { to });
  } catch (e) {
    if (e instanceof HireError) return { message: e.message };
    throw e;
  }
  refresh(appId);
  return { ok: true, message: "Moved" };
}

export async function scheduleAction(appId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("pipeline.edit");
  try {
    await scheduleInterview(user, appId, Object.fromEntries(["kind", "name", "scheduledAt", "durationMins", "meetingUrl", "briefUrl", "dueOn"].map((k) => [k, fd.get(k) ?? undefined])), fd.getAll("panel").map(String));
  } catch (e) {
    return fail(e);
  }
  refresh(appId);
  return { ok: true, message: "Scheduled" };
}

export async function interviewStatusAction(appId: string, interviewId: string, status: string): Promise<{ ok?: boolean; message?: string }> {
  const user = await requireUser();
  try {
    await updateInterview(user, interviewId, { status });
  } catch (e) {
    if (e instanceof HireError) return { message: e.message };
    throw e;
  }
  refresh(appId);
  revalidatePath(`/interviews/${interviewId}`);
  return { ok: true, message: "Saved" };
}

export async function submissionAction(appId: string, interviewId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await updateInterview(user, interviewId, { submissionUrl: fd.get("submissionUrl") });
  } catch (e) {
    return fail(e);
  }
  refresh(appId);
  return { ok: true, message: "Saved" };
}

export async function offerDraftAction(appId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("offers.edit");
  try {
    const o = await draftOffer(user, appId, Object.fromEntries(["monthlyPay", "joiningDate", "endDate", "letterUrl", "notes"].map((k) => [k, fd.get(k) ?? undefined])));
    refresh(appId);
    revalidatePath("/offers");
    return { ok: true, message: o.status === "PENDING_APPROVAL" ? `${o.code} needs approval; we've asked in Pit` : `${o.code} is ready to send` };
  } catch (e) {
    return fail(e);
  }
}

export async function offerStepAction(appId: string, offerId: string, step: "approve" | "send_back" | "sent" | "accepted" | "declined" | "withdraw", _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await offerAction(user, offerId, step, { reason: fd.get("reason"), letterUrl: fd.get("letterUrl") });
  } catch (e) {
    return fail(e);
  }
  refresh(appId);
  revalidatePath("/offers");
  return { ok: true, message: step === "accepted" ? "Hired. Handing them to AntBox People." : "Saved" };
}
