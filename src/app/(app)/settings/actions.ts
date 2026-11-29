"use server";

import { revalidatePath } from "next/cache";
import { requireCapability } from "@/lib/session";
import type { ActionResult } from "@/components/action-form";
import { HireError } from "@/server/errors";
import { addTrack, saveSetting, setTrackActive } from "@/server/settings";
import { discardCall, retryUnsent } from "@/server/outbox";
import { runDaily } from "@/server/daily";
import { SCORECARD_KINDS } from "@/lib/settings";

function fail(e: unknown): ActionResult {
  if (e instanceof HireError) return { message: e.message, fieldErrors: e.fieldErrors };
  throw e;
}

const num = (fd: FormData, k: string) => Number(String(fd.get(k) ?? "").replace(/[,₹\s]/g, ""));

export async function generalAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("settings.manage");
  try {
    await saveSetting(user, "internship_end_date", String(fd.get("internship_end_date") ?? ""));
    await saveSetting(user, "stuck_after_days", num(fd, "stuck_after_days"));
    await saveSetting(user, "feedback_due_hours", num(fd, "feedback_due_hours"));
    await saveSetting(user, "referral_waiting_days", num(fd, "referral_waiting_days"));
    await saveSetting(user, "retention_days", num(fd, "retention_days"));
    await saveSetting(user, "duplicate_window_days", num(fd, "duplicate_window_days"));
    await saveSetting(user, "approval_above", num(fd, "approval_above") || 0);
    await saveSetting(user, "approve_all_fte", fd.get("approve_all_fte") === "on");
    await saveSetting(user, "allow_self_approval", fd.get("allow_self_approval") === "on");
    await saveSetting(user, "pit_space", String(fd.get("pit_space") ?? "").trim().toUpperCase());
    await saveSetting(user, "approver_id", String(fd.get("approver_id") ?? ""));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/settings");
  return { ok: true, message: "Saved" };
}

/** Scorecards typed one point per line: "Point name: guidance". */
export async function scorecardsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("settings.manage");
  const value: Record<string, { label: string; guidance: string }[]> = {};
  for (const k of SCORECARD_KINDS) {
    value[k] = String(fd.get(k) ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const i = l.indexOf(":");
        return i > 0 ? { label: l.slice(0, i).trim(), guidance: l.slice(i + 1).trim() } : { label: l, guidance: "" };
      });
    if (!value[k].length) return { message: "Every kind of round needs at least one point.", fieldErrors: { [k]: "Add at least one point." } };
  }
  try {
    await saveSetting(user, "scorecards", value);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/settings/scorecards");
  return { ok: true, message: "Saved. New scorecards use these; submitted ones keep what they scored." };
}

export async function addTrackAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireCapability("settings.manage");
  try {
    await addTrack(user, fd.get("name"));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/settings");
  return { ok: true, message: "Added" };
}

export async function trackActiveAction(id: string, active: boolean) {
  const user = await requireCapability("settings.manage");
  await setTrackActive(user, id, active);
  revalidatePath("/settings");
  return { ok: true, message: active ? "Switched on" : "Switched off" };
}

export async function retryAction() {
  await requireCapability("settings.manage");
  const r = await retryUnsent({ includeFailed: true });
  revalidatePath("/settings/connections");
  return { ok: true, message: `Tried ${r.tried}, ${r.sent} went through.` };
}

export async function discardAction(id: string) {
  await requireCapability("settings.manage");
  await discardCall(id);
  revalidatePath("/settings/connections");
  return { ok: true, message: "Dropped" };
}

export async function runDailyAction() {
  await requireCapability("settings.manage");
  const r = await runDaily();
  revalidatePath("/settings/connections");
  return { ok: true, message: `Retried ${r.retried.tried}, finished ${r.handOvers} hand-overs, sent ${r.todos} to-dos.` };
}
