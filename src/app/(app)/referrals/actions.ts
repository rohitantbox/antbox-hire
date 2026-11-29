"use server";

import { revalidatePath } from "next/cache";
import { requireCapability } from "@/lib/session";
import type { ActionResult } from "@/components/action-form";
import { HireError } from "@/server/errors";
import { decline, takeIn } from "@/server/referrals";

function fail(e: unknown): ActionResult {
  if (e instanceof HireError) return { message: e.message, fieldErrors: e.fieldErrors };
  throw e;
}

export async function takeInAction(referralId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("referrals.triage");
  try {
    const r = await takeIn(user, referralId, String(fd.get("roleId") ?? "") || null);
    revalidatePath("/referrals");
    return { ok: true, message: "Taken in", redirectTo: r.applicationId ? `/applications/${r.applicationId}` : `/candidates/${r.candidateId}` };
  } catch (e) {
    return fail(e);
  }
}

export async function declineAction(referralId: string, _p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("referrals.triage");
  try {
    await decline(user, referralId, fd.get("kind") === "DUPLICATE" ? "DUPLICATE" : "DECLINED", String(fd.get("reason") ?? "").trim() || null);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/referrals");
  return { ok: true, message: "Done. The referrer sees it in People." };
}
