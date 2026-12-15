CREATE TABLE "sample_companies" (
	"sample_id" uuid PRIMARY KEY NOT NULL,
	"origin_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"steps_done" integer DEFAULT 0 NOT NULL,
	"busy_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sample_companies_not_itself_ck" CHECK (sample_id <> origin_id)
);
--> statement-breakpoint
ALTER TABLE "sample_companies" ADD CONSTRAINT "sample_companies_sample_id_tenants_id_fk" FOREIGN KEY ("sample_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sample_companies" ADD CONSTRAINT "sample_companies_origin_id_tenants_id_fk" FOREIGN KEY ("origin_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sample_companies" ADD CONSTRAINT "sample_companies_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sample_companies_user_uq" ON "sample_companies" USING btree ("user_id");--> statement-breakpoint
-- Hand-written. Posted journal entries could not be changed, but nothing stopped a DELETE. Now they can't be
-- deleted either, and neither can their lines. The one exception: removing a whole sample company, when
-- platform code sets oboo.removing_tenant to its id for that one transaction.
CREATE OR REPLACE FUNCTION oboo_trg_posted_entry_delete_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'posted' AND current_setting('oboo.removing_tenant', true) IS DISTINCT FROM OLD.tenant_id::text THEN
    RAISE EXCEPTION 'Posted journal entry % cannot be deleted; record a reversal entry instead', OLD.number
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER journal_entries_no_delete
  BEFORE DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION oboo_trg_posted_entry_delete_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION oboo_trg_posted_line_delete_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_status text;
BEGIN
  IF current_setting('oboo.removing_tenant', true) IS NOT DISTINCT FROM OLD.tenant_id::text THEN
    RETURN OLD;
  END IF;
  SELECT status INTO v_status FROM journal_entries WHERE id = OLD.entry_id;
  IF v_status = 'posted' THEN
    RAISE EXCEPTION 'Lines of a posted journal entry cannot be deleted'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER journal_lines_no_delete
  BEFORE DELETE ON journal_lines
  FOR EACH ROW EXECUTE FUNCTION oboo_trg_posted_line_delete_guard();
