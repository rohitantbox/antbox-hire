import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as tables from "./schema";
import * as views from "./views";

const schema = { ...tables, ...views };

declare global {
  // Reuse one pool across hot reloads in development.
  var __pgClient: ReturnType<typeof postgres> | undefined;
}

/** postgres-js forwards unknown URL params to the server, and Postgres rejects libpq-only ones. */
export function cleanDatabaseUrl(raw: string) {
  const url = new URL(raw);
  url.searchParams.delete("channel_binding");
  return url.toString();
}

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // prepare: false keeps us compatible with Neon's pooled (PgBouncer) endpoint.
  return postgres(cleanDatabaseUrl(url), {
    prepare: false,
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    idle_timeout: 20,
    ...(process.env.QUERY_LOG ? { debug: (_c: number, q: string) => console.log(`[q] ${Date.now()} ${q.replace(/\s+/g, " ").slice(0, 140)}`) } : {}),
  });
}

function createDb() {
  // Local UI preview only (scripts/preview-db.mjs): an in-process Postgres instead of Neon.
  if (process.env.PGLITE_DIR && process.env.NODE_ENV !== "production") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PGlite } = require("@electric-sql/pglite");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle: pglite } = require("drizzle-orm/pglite");
    return pglite(new PGlite(process.env.PGLITE_DIR), { schema, casing: "snake_case" }) as ReturnType<typeof drizzle<typeof schema>>;
  }
  const client = globalThis.__pgClient ?? createClient();
  if (process.env.NODE_ENV !== "production") globalThis.__pgClient = client;
  return drizzle(client, { schema, casing: "snake_case" });
}

type Db = ReturnType<typeof createDb>;
let instance: Db | undefined;

/**
 * Connects on first use, not when the module loads, so `next build` never needs the database
 * (Vercel evaluates route modules while collecting page data).
 */
export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    instance ??= createDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
export type DB = typeof db;
export { schema };
