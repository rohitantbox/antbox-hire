import "server-only";
import { cache } from "react";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { settings, tracks } from "@/db/schema";
import { can, type Viewer } from "@/lib/permissions";
import { mergeSettings, validateSetting, type SettingKey, type Settings } from "@/lib/settings";
import { audit } from "./audit";
import { HireError } from "./errors";
import { hireTeam } from "./people";

export const getSettings = cache(async (): Promise<Settings> => mergeSettings(await db.select({ key: settings.key, value: settings.value }).from(settings)));

export async function saveSetting<K extends SettingKey>(viewer: Viewer, key: K, value: unknown) {
  if (!can(viewer, "settings.manage")) throw new HireError("Only a Hire admin can change settings.");
  const checked = validateSetting(key, value);
  if (!checked.ok) throw new HireError(checked.message);
  if (key === "approver_id" && checked.value) {
    const team = await hireTeam();
    if (!team.some((p) => p.id === checked.value && p.permissions.includes("hire.admin"))) throw new HireError("Offer approvals can only go to a Hire admin.");
  }
  const before = (await getSettings())[key];
  await db.transaction(async (tx) => {
    await tx
      .insert(settings)
      .values({ key, value: checked.value as object, updatedById: viewer.id })
      .onConflictDoUpdate({ target: settings.key, set: { value: checked.value as object, updatedById: viewer.id, updatedAt: new Date() } });
    await audit({ actorId: viewer.id, action: "setting.update", entity: "setting", entityId: key, changes: { [key]: { from: before, to: checked.value } } }, tx);
  });
}

// ── Tracks ──────────────────────────────────────────────────────────────

export const listTracks = cache(async (opts: { includeInactive?: boolean } = {}) => {
  const q = db.select().from(tracks).orderBy(asc(tracks.name));
  return opts.includeInactive ? q : q.where(eq(tracks.active, true));
});

function cleanName(raw: unknown) {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!name) throw new HireError("Give the track a name.");
  if (name.length > 60) throw new HireError("Keep the name under 60 characters.");
  return name;
}

export async function addTrack(viewer: Viewer, rawName: unknown) {
  if (!can(viewer, "settings.manage")) throw new HireError("Only a Hire admin can add tracks.");
  const name = cleanName(rawName);
  const [clash] = await db.select({ id: tracks.id }).from(tracks).where(eq(sql`lower(${tracks.name})`, name.toLowerCase())).limit(1);
  if (clash) throw new HireError(`"${name}" already exists.`);
  await db.transaction(async (tx) => {
    const [row] = await tx.insert(tracks).values({ name }).returning({ id: tracks.id });
    await audit({ actorId: viewer.id, action: "track.create", entity: "track", entityId: row.id, changes: { name: { from: null, to: name } } }, tx);
  });
}

/** Tracks are never deleted (roles point at them); they're switched off. */
export async function setTrackActive(viewer: Viewer, id: string, active: boolean) {
  if (!can(viewer, "settings.manage")) throw new HireError("Only a Hire admin can change tracks.");
  await db.transaction(async (tx) => {
    await tx.update(tracks).set({ active }).where(eq(tracks.id, id));
    await audit({ actorId: viewer.id, action: "track.update", entity: "track", entityId: id, changes: { active: { from: !active, to: active } } }, tx);
  });
}
