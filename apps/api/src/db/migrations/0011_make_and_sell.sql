CREATE TABLE "mrp_bom_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"bom_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" numeric(14, 3) DEFAULT '0' NOT NULL,
	"sequence" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "mrp_bom_lines_qty_ck" CHECK (quantity > 0)
);
--> statement-breakpoint
CREATE TABLE "mrp_boms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" numeric(14, 3) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mrp_boms_tenant_id_uq" UNIQUE("tenant_id","id"),
	CONSTRAINT "mrp_boms_tenant_product_uq" UNIQUE("tenant_id","product_id"),
	CONSTRAINT "mrp_boms_qty_ck" CHECK (quantity > 0)
);
--> statement-breakpoint
CREATE TABLE "mrp_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"number" text NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" numeric(14, 3) DEFAULT '0' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_by" uuid,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mrp_orders_tenant_id_uq" UNIQUE("tenant_id","id"),
	CONSTRAINT "mrp_orders_tenant_number_uq" UNIQUE("tenant_id","number"),
	CONSTRAINT "mrp_orders_qty_ck" CHECK (quantity > 0),
	CONSTRAINT "mrp_orders_status_ck" CHECK (status in ('draft', 'done', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "pos_order_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"description" text NOT NULL,
	"quantity" numeric(14, 3) DEFAULT '0' NOT NULL,
	"unit_price" numeric(14, 2) DEFAULT '0' NOT NULL,
	"tax_rate" numeric(5, 2) DEFAULT '0' NOT NULL,
	"subtotal" numeric(14, 2) DEFAULT '0' NOT NULL,
	"sequence" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "pos_order_lines_qty_ck" CHECK (quantity > 0)
);
--> statement-breakpoint
CREATE TABLE "pos_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"number" text NOT NULL,
	"partner_id" uuid,
	"payment" text DEFAULT 'cash' NOT NULL,
	"amount_untaxed" numeric(14, 2) DEFAULT '0' NOT NULL,
	"amount_tax" numeric(14, 2) DEFAULT '0' NOT NULL,
	"amount_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_orders_tenant_id_uq" UNIQUE("tenant_id","id"),
	CONSTRAINT "pos_orders_tenant_number_uq" UNIQUE("tenant_id","number"),
	CONSTRAINT "pos_orders_payment_ck" CHECK (payment in ('cash', 'card'))
);
--> statement-breakpoint
ALTER TABLE "mrp_bom_lines" ADD CONSTRAINT "mrp_bom_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mrp_bom_lines" ADD CONSTRAINT "mrp_bom_lines_bom_fk" FOREIGN KEY ("tenant_id","bom_id") REFERENCES "public"."mrp_boms"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mrp_bom_lines" ADD CONSTRAINT "mrp_bom_lines_product_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mrp_boms" ADD CONSTRAINT "mrp_boms_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mrp_boms" ADD CONSTRAINT "mrp_boms_product_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mrp_orders" ADD CONSTRAINT "mrp_orders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mrp_orders" ADD CONSTRAINT "mrp_orders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mrp_orders" ADD CONSTRAINT "mrp_orders_product_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_order_lines" ADD CONSTRAINT "pos_order_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_order_lines" ADD CONSTRAINT "pos_order_lines_order_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "public"."pos_orders"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_order_lines" ADD CONSTRAINT "pos_order_lines_product_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_partner_fk" FOREIGN KEY ("tenant_id","partner_id") REFERENCES "public"."partners"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mrp_bom_lines_bom_idx" ON "mrp_bom_lines" USING btree ("tenant_id","bom_id");--> statement-breakpoint
CREATE INDEX "mrp_orders_status_idx" ON "mrp_orders" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "pos_order_lines_order_idx" ON "pos_order_lines" USING btree ("tenant_id","order_id");--> statement-breakpoint
CREATE INDEX "pos_orders_created_idx" ON "pos_orders" USING btree ("tenant_id","created_at");--> statement-breakpoint
-- Tenant isolation and grants for the manufacturing and point of sale tables.
SELECT oboo_apply_tenant_rls();
