import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_products_bundle_config_discount_type" AS ENUM('percent', 'fixed');
  CREATE TABLE "orders_stock_reservations" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"variant_id" integer NOT NULL,
  	"quantity" numeric NOT NULL
  );
  
  CREATE TABLE "products_bundle_config_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"variant_id" integer,
  	"quantity" numeric
  );
  
  ALTER TABLE "orders" ALTER COLUMN "provider_order_id" DROP NOT NULL;
  ALTER TABLE "products" ADD COLUMN "bundle_config_discount_type" "enum_products_bundle_config_discount_type" DEFAULT 'percent';
  ALTER TABLE "products" ADD COLUMN "bundle_config_discount_value" numeric;
  ALTER TABLE "orders_stock_reservations" ADD CONSTRAINT "orders_stock_reservations_variant_id_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders_stock_reservations" ADD CONSTRAINT "orders_stock_reservations_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "products_bundle_config_items" ADD CONSTRAINT "products_bundle_config_items_variant_id_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "products_bundle_config_items" ADD CONSTRAINT "products_bundle_config_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_stock_reservations_order_idx" ON "orders_stock_reservations" USING btree ("_order");
  CREATE INDEX "orders_stock_reservations_parent_id_idx" ON "orders_stock_reservations" USING btree ("_parent_id");
  CREATE INDEX "orders_stock_reservations_variant_idx" ON "orders_stock_reservations" USING btree ("variant_id");
  CREATE INDEX "products_bundle_config_items_order_idx" ON "products_bundle_config_items" USING btree ("_order");
  CREATE INDEX "products_bundle_config_items_parent_id_idx" ON "products_bundle_config_items" USING btree ("_parent_id");
  CREATE INDEX "products_bundle_config_items_variant_idx" ON "products_bundle_config_items" USING btree ("variant_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "orders_stock_reservations" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "products_bundle_config_items" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "orders_stock_reservations" CASCADE;
  DROP TABLE "products_bundle_config_items" CASCADE;
  ALTER TABLE "orders" ALTER COLUMN "provider_order_id" SET NOT NULL;
  ALTER TABLE "products" DROP COLUMN "bundle_config_discount_type";
  ALTER TABLE "products" DROP COLUMN "bundle_config_discount_value";
  DROP TYPE "public"."enum_products_bundle_config_discount_type";`)
}
