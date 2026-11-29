-- The tracks AntBox trains and hires for (the same list as Pit's Sourcing and Cohort categories).
INSERT INTO "hire"."tracks" ("name") VALUES
  ('SDE'), ('Inbound & CS'), ('Data Analytics'), ('GTM'), ('RevOps'), ('Ops & Delivery')
ON CONFLICT ("name") DO NOTHING;
