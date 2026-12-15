CREATE TABLE "crm_setups" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"template" text DEFAULT 'general' NOT NULL,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"lost_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "closing_date" date;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "tags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "custom" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "crm_setups" ADD CONSTRAINT "crm_setups_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_setups" ADD CONSTRAINT "crm_setups_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_leads_closing_idx" ON "crm_leads" USING btree ("tenant_id","status","closing_date");--> statement-breakpoint

-- Written by hand from here on.
-- Deals that were already won or lost count as closed when they last changed.
UPDATE "crm_leads" SET "closed_at" = "updated_at" WHERE "status" IN ('won', 'lost');
--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_custom_ck" CHECK (jsonb_typeof("custom") = 'object');
--> statement-breakpoint
-- Tenant isolation for the new table (the helper of 0003 only touches tables without a policy).
SELECT oboo_apply_tenant_rls();
