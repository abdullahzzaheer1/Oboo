ALTER TABLE "products" ADD COLUMN "low_stock_level" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_low_stock_level_ck" CHECK (low_stock_level >= 0);