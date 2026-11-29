import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { codeCounters } from "@/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** The next number in a scope, never reused, even if the row it was for is deleted. */
export async function nextCode(prefix: string, width: number, tx: Tx | typeof db = db) {
  const [row] = await tx
    .insert(codeCounters)
    .values({ scope: prefix, last: 1 })
    .onConflictDoUpdate({ target: codeCounters.scope, set: { last: sql`${codeCounters.last} + 1` } })
    .returning({ last: codeCounters.last });
  return `${prefix}-${String(row.last).padStart(width, "0")}`;
}
