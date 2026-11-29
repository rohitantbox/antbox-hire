import "server-only";
import { db } from "@/db";
import { auditLog } from "@/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Field-by-field difference between two records, for the audit log. */
export function diff(before: Record<string, unknown> | null, after: Record<string, unknown>) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const [k, to] of Object.entries(after)) {
    const from = before?.[k] ?? null;
    if (JSON.stringify(from) !== JSON.stringify(to ?? null)) changes[k] = { from, to: to ?? null };
  }
  return changes;
}

export async function audit(
  entry: { actorId: string | null; action: string; entity: string; entityId?: string | null; changes?: Record<string, { from: unknown; to: unknown }> },
  tx: Tx | typeof db = db,
) {
  if (entry.changes && !Object.keys(entry.changes).length) return;
  await tx.insert(auditLog).values({ ...entry, entityId: entry.entityId ?? null, changes: entry.changes ?? null });
}
