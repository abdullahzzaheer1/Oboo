-- Oboo: tenant isolation (row-level security), least-privilege grants and accounting integrity.
-- Hand-written ("custom") migration. Every statement is separated by a breakpoint because some
-- drivers execute one statement per call.

-- 1. The unprivileged role every tenant-scoped transaction switches to (SET LOCAL ROLE oboo_app).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'oboo_app') THEN
    CREATE ROLE oboo_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  EXECUTE format('GRANT oboo_app TO %I', current_user);
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Could not grant oboo_app to %: % (grant it manually if SET ROLE fails)', current_user, SQLERRM;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO oboo_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION oboo_current_tenant() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;
--> statement-breakpoint

-- 2. Idempotent helper: enable RLS + a tenant_isolation policy on every table with a tenant_id
--    column. Re-run `SELECT oboo_apply_tenant_rls();` in any future migration that adds tables.
--    `sessions` is platform-only and is never granted to oboo_app.
CREATE OR REPLACE FUNCTION oboo_apply_tenant_rls() RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attname = 'tenant_id' AND NOT a.attisdropped
      AND c.relname <> 'sessions'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', r.relname);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = r.relname AND policyname = 'tenant_isolation'
    ) THEN
      EXECUTE format(
        'CREATE POLICY tenant_isolation ON %I USING (tenant_id = oboo_current_tenant()) WITH CHECK (tenant_id = oboo_current_tenant())',
        r.relname
      );
    END IF;
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO oboo_app', r.relname);
  END LOOP;
END $$;
--> statement-breakpoint
SELECT oboo_apply_tenant_rls();
--> statement-breakpoint

-- 3. Narrower rules for platform tables visible inside a tenant transaction.
--    tenants: a tenant sees only itself and cannot change its own plan, status or slug.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_self ON tenants USING (id = oboo_current_tenant()) WITH CHECK (id = oboo_current_tenant());
--> statement-breakpoint
GRANT SELECT ON tenants TO oboo_app;
--> statement-breakpoint
GRANT UPDATE (name, industry, settings, setup_completed, updated_at) ON tenants TO oboo_app;
--> statement-breakpoint
--    users: only members of the current tenant are visible, and never the password hash.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_members ON users USING (
  EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = users.id AND m.tenant_id = oboo_current_tenant())
);
--> statement-breakpoint
GRANT SELECT (id, email, name, is_active, last_login_at, created_at, updated_at) ON users TO oboo_app;
--> statement-breakpoint
--    memberships are created by platform code only; tenants may change role, status, preferences.
REVOKE INSERT, UPDATE, DELETE ON memberships FROM oboo_app;
--> statement-breakpoint
GRANT UPDATE (role_id, status, preferences, updated_at) ON memberships TO oboo_app;
--> statement-breakpoint
--    audit log is append-only for the application.
REVOKE UPDATE, DELETE ON audit_logs FROM oboo_app;
--> statement-breakpoint

-- 4. Accounting integrity, enforced by the database regardless of application bugs.
CREATE OR REPLACE FUNCTION oboo_assert_entry_balanced(p_entry uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_status text;
  v_debit numeric;
  v_credit numeric;
  v_lines int;
BEGIN
  SELECT status INTO v_status FROM journal_entries WHERE id = p_entry;
  IF v_status IS DISTINCT FROM 'posted' THEN
    RETURN;
  END IF;
  SELECT coalesce(sum(debit), 0), coalesce(sum(credit), 0), count(*)
    INTO v_debit, v_credit, v_lines
    FROM journal_lines WHERE entry_id = p_entry;
  IF v_lines < 2 OR v_debit <> v_credit OR v_debit = 0 THEN
    RAISE EXCEPTION 'Journal entry % is not balanced (debit %, credit %, lines %)', p_entry, v_debit, v_credit, v_lines
      USING ERRCODE = 'check_violation';
  END IF;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION oboo_trg_entry_balanced() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM oboo_assert_entry_balanced(NEW.id);
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER journal_entries_balanced
  AFTER INSERT OR UPDATE ON journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION oboo_trg_entry_balanced();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION oboo_trg_line_balanced() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM oboo_assert_entry_balanced(OLD.entry_id);
  ELSE
    PERFORM oboo_assert_entry_balanced(NEW.entry_id);
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER journal_lines_balanced
  AFTER INSERT OR UPDATE OR DELETE ON journal_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION oboo_trg_line_balanced();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION oboo_trg_posted_entry_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'posted' THEN
    RAISE EXCEPTION 'Posted journal entry % is immutable; record a reversal entry instead', OLD.number
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER journal_entries_immutable
  BEFORE UPDATE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION oboo_trg_posted_entry_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION oboo_trg_posted_line_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM journal_entries WHERE id = NEW.entry_id;
  IF v_status = 'posted' THEN
    RAISE EXCEPTION 'Lines of a posted journal entry cannot be added or changed'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER journal_lines_immutable
  BEFORE INSERT OR UPDATE ON journal_lines
  FOR EACH ROW EXECUTE FUNCTION oboo_trg_posted_line_guard();
