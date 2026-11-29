-- One-time setup per Neon branch, run by the database owner (people_owner) in the Neon SQL editor.
-- Creates Hire's own role and schema. Hire reads the other apps only through the views they grant it:
--   People  drizzle/0031_hire_views.sql   hire_people_v, hire_access_v, hire_referrals_v, hire_referral_files_v
--   Trail   drizzle/0014_hire_demand.sql  hire_demand_v (in Trail's cs schema, granted to hire_app)
--   Finance drizzle/00xx_hire_budget.sql  hire_budget_v (in Finance's schema, granted to hire_app)
--
-- Do NOT create this role through the Neon console or API: those roles join neon_superuser,
-- which can read every table. A role created in SQL starts with no privileges.

-- 1. The owner role for Hire's schema (no login).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hire_app') THEN CREATE ROLE hire_app NOLOGIN; END IF;
END $$;
GRANT hire_app TO people_owner WITH SET TRUE, INHERIT FALSE;
-- Drizzle's migrator runs CREATE SCHEMA IF NOT EXISTS, which needs this even when the schema exists.
GRANT CREATE ON DATABASE people TO hire_app;
CREATE SCHEMA IF NOT EXISTS hire AUTHORIZATION hire_app;
-- Trail's and Finance's views live in their schemas; Hire finds them by name.
ALTER ROLE hire_app SET search_path = hire, public, cs, finance;

-- 2. The login the Hire app uses. Pick a long random password and put it only in Vercel's
--    DATABASE_URL for Hire. Never commit it.
-- CREATE ROLE hire_login LOGIN PASSWORD '<random>' IN ROLE hire_app;
-- ALTER ROLE hire_login SET search_path = hire, public, cs, finance;
-- ALTER ROLE hire_login SET role = hire_app;

-- 3. Then apply People's, Trail's and Finance's view migrations (each grants hire_app SELECT on its views),
--    then Hire's migrations (npm run db:migrate with DIRECT_DATABASE_URL set to hire_login).
