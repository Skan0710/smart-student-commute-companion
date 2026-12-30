-- Lock down the Supabase database.
--
-- This app uses Supabase for sign-in only: all data is read and written by the
-- backend (SQLite), and the browser never queries a Supabase table. So the
-- public (anon) and signed-in (authenticated) roles need no access at all.
--
-- Run in Supabase Dashboard > SQL Editor. Safe to run more than once.
-- The service role is unaffected.

DO $$
DECLARE
  t record;
  p record;
BEGIN
  -- 1. Row Level Security on every table in the public schema
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t.tablename);
  END LOOP;

  -- 2. Drop every policy that lets a browser role in
  FOR p IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public' AND NOT (roles = '{service_role}')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

-- 3. Tables created later start closed too
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

-- Check: rls_enabled must be true everywhere, and the second query must return no rows.
SELECT tablename, rowsecurity AS rls_enabled FROM pg_tables WHERE schemaname = 'public' ORDER BY 1;
SELECT grantee, table_name, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated');
