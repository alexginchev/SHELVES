-- Shelves authenticates readers in Express, not through Supabase Auth.
-- Client/API roles must never query this private schema directly. The trusted
-- postgres backend has BYPASSRLS; these policies do not replace app ownership
-- checks or protect against a compromised backend/database credential.
DO $security$
DECLARE
  app_schema text := current_schema();
  relation record;
BEGIN
  IF app_schema IS NULL OR (app_schema <> 'shelves' AND app_schema !~ '^shelves_test_[a-f0-9]{32}$') THEN
    RAISE EXCEPTION 'Refusing to harden an unexpected schema: %', app_schema;
  END IF;

  EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC, anon, authenticated, service_role, authenticator', app_schema);
  EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM PUBLIC, anon, authenticated, service_role, authenticator', app_schema);
  EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM PUBLIC, anon, authenticated, service_role, authenticator', app_schema);
  EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM PUBLIC, anon, authenticated, service_role, authenticator', app_schema);
  EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role, authenticator', app_schema);
  EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role, authenticator', app_schema);

  FOR relation IN
    SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname=app_schema AND c.relkind IN ('r','p')
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', app_schema, relation.relname);
    EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY', app_schema, relation.relname);
    EXECUTE format('DROP POLICY IF EXISTS shelves_backend_only ON %I.%I', app_schema, relation.relname);
    EXECUTE format('CREATE POLICY shelves_backend_only ON %I.%I AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false)', app_schema, relation.relname);
    EXECUTE format('COMMENT ON POLICY shelves_backend_only ON %I.%I IS %L', app_schema, relation.relname,
      'Backend-only data. Deny direct client SELECT/INSERT/UPDATE/DELETE even if a permissive policy is added. Shelves server authorizes readers; its trusted BYPASSRLS connection is unaffected.');
  END LOOP;
END
$security$;
