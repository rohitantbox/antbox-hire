import "server-only";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { outbox } from "@/db/schema";

/**
 * Every call Hire makes to another app. Stored in hire.outbox first, then sent; the other app de-duplicates on the
 * idempotency key, so a retry never does anything twice. Plain node:https because fetch() adds sec-fetch-* headers,
 * which People treats as a browser and refuses.
 *
 * People: PEOPLE_URL + INTERNAL_API_SECRET (the same secret People has).
 * Pit:    PIT_URL + PIT_API_KEY (Hire's key in Pit's INTERNAL_API_KEYS, "hire:<key>").
 */
export type Target = "PEOPLE" | "PIT";

const ENV: Record<Target, { url: string | undefined; key: string | undefined; name: string; vars: string }> = {
  get PEOPLE() {
    return { url: process.env.PEOPLE_URL, key: process.env.INTERNAL_API_SECRET, name: "AntBox People", vars: "PEOPLE_URL and INTERNAL_API_SECRET" };
  },
  get PIT() {
    return { url: process.env.PIT_URL, key: process.env.PIT_API_KEY, name: "AntBox Pit", vars: "PIT_URL and PIT_API_KEY" };
  },
};

export const connected = (t: Target) => Boolean(ENV[t].url && ENV[t].key);

export function appUrl(t: Target, path = "/") {
  const base = ENV[t].url;
  return base ? new URL(path, base).toString() : null;
}

function post(t: Target, path: string, body: unknown, user: string | null): Promise<{ status: number; text: string }> {
  const env = ENV[t];
  const url = new URL(path, env.url!);
  const data = Buffer.from(JSON.stringify(body));
  const send = url.protocol === "http:" ? httpRequest : httpsRequest;
  return new Promise((resolve, reject) => {
    const req = send(
      url,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": data.length,
          authorization: `Bearer ${env.key}`,
          "x-caller-app": "hire",
          // People's internal API logs this as the person who asked.
          ...(user ? { "x-trail-user": `Hire · ${user}`.slice(0, 120) } : {}),
        },
        timeout: 15_000,
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (text += c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
      },
    );
    req.on("timeout", () => req.destroy(new Error(`${env.name} didn't answer within 15 seconds`)));
    req.on("error", reject);
    req.end(data);
  });
}

type Row = typeof outbox.$inferSelect;

async function deliver(id: string): Promise<Row | undefined> {
  const [row] = await db.select().from(outbox).where(eq(outbox.id, id)).limit(1);
  if (!row || row.status === "SENT") return row;
  const env = ENV[row.target];
  if (!connected(row.target)) {
    const lastError = `Not connected to ${env.name} yet: ${env.vars} aren't set in Hire.`;
    await db.update(outbox).set({ lastError }).where(eq(outbox.id, id));
    return { ...row, lastError };
  }
  try {
    const res = await post(row.target, row.path, row.target === "PEOPLE" ? { ...row.body, idempotency_key: row.idempotencyKey } : row.body, row.byName);
    const ok = res.status >= 200 && res.status < 300;
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(res.text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
    const lastError = ok ? null : (typeof parsed?.error === "string" ? parsed.error : null) ?? `${env.name} answered ${res.status}`;
    // A 4xx is a refusal that won't fix itself (FAILED, shown in Settings → Connections). 404 stays PENDING: it usually
    // means the other app hasn't shipped that endpoint yet, and the call should go through once it does. 5xx and
    // network errors stay PENDING too. The daily job retries everything PENDING.
    const refused = res.status >= 400 && res.status < 500 && res.status !== 404;
    const status = ok ? "SENT" : refused ? "FAILED" : "PENDING";
    await db
      .update(outbox)
      .set({ status, lastError, response: ok ? parsed : null, attempts: sql`${outbox.attempts} + 1`, sentAt: ok ? new Date() : null })
      .where(eq(outbox.id, id));
    return { ...row, status, lastError, response: ok ? parsed : null };
  } catch (e) {
    const lastError = e instanceof Error ? e.message : `Couldn't reach ${env.name}`;
    await db.update(outbox).set({ lastError, attempts: sql`${outbox.attempts} + 1` }).where(eq(outbox.id, id));
    return { ...row, lastError };
  }
}

/**
 * Queue a call and try it now. Never throws: a failed call waits in the outbox for a retry.
 * The same key twice is a no-op (returns the earlier call).
 */
export async function send(call: { target: Target; path: string; body: Record<string, unknown>; key: string; label: string; by?: string | null }) {
  const [row] = await db
    .insert(outbox)
    .values({ target: call.target, path: call.path, body: call.body, idempotencyKey: call.key, label: call.label, byName: call.by ?? null })
    .onConflictDoNothing({ target: outbox.idempotencyKey })
    .returning({ id: outbox.id });
  if (!row) {
    const [earlier] = await db.select().from(outbox).where(eq(outbox.idempotencyKey, call.key)).limit(1);
    return earlier;
  }
  return deliver(row.id);
}

/** Calls not yet accepted, newest first. */
export function unsentCalls() {
  return db.select().from(outbox).where(inArray(outbox.status, ["PENDING", "FAILED"])).orderBy(desc(outbox.createdAt)).limit(200);
}

export function recentCalls(limit = 30) {
  return db.select().from(outbox).where(eq(outbox.status, "SENT")).orderBy(desc(outbox.sentAt)).limit(limit);
}

/** Try waiting calls again, oldest first. FAILED ones only when asked (they were refused). */
export async function retryUnsent(opts: { includeFailed?: boolean; target?: Target } = {}) {
  const statuses: ("PENDING" | "FAILED")[] = opts.includeFailed ? ["PENDING", "FAILED"] : ["PENDING"];
  const rows = await db
    .select({ id: outbox.id })
    .from(outbox)
    .where(and(inArray(outbox.status, statuses), opts.target ? eq(outbox.target, opts.target) : undefined))
    .orderBy(outbox.createdAt)
    .limit(100);
  let sent = 0;
  for (const r of rows) if ((await deliver(r.id))?.status === "SENT") sent++;
  return { tried: rows.length, sent };
}

/** Drop a refused call nobody needs any more. */
export async function discardCall(id: string) {
  await db.delete(outbox).where(and(eq(outbox.id, id), inArray(outbox.status, ["PENDING", "FAILED"])));
}
