import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Hire migrates only its own `hire` schema, and keeps its migrations table there too.
export default defineConfig({
  schema: ["./src/db/schema.ts"],
  out: "./drizzle",
  dialect: "postgresql",
  schemaFilter: ["hire"],
  migrations: { schema: "hire", table: "__hire_migrations" },
  dbCredentials: { url: (process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || "").replace(/[?&]channel_binding=[^&]*/, "") },
  strict: true,
});
