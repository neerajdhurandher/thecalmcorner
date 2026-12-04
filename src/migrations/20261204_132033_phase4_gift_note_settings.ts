import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "gift_note_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"price_paise" numeric DEFAULT 5000 NOT NULL,
  	"free_enabled" boolean DEFAULT false,
  	"free_until" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  `)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "gift_note_settings" CASCADE;`)
}
