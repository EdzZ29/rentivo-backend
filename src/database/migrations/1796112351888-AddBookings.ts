import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bookings (request to book, pay at pick-up) and the per-category booking fields renters answer
 * (driver details, guests, venue, …). Generated from the entities with migration:generate.
 */

export class AddBookings1796112351888 implements MigrationInterface {
  name = 'AddBookings1796112351888';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TYPE "public"."booking_status" AS ENUM(
                'REQUESTED',
                'CONFIRMED',
                'DECLINED',
                'CANCELLED',
                'COMPLETED'
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."payment_method" AS ENUM('PAY_AT_PICKUP')
        `);
    await queryRunner.query(`
            CREATE TABLE "bookings" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "reference" character varying(12) NOT NULL,
                "listing_id" uuid NOT NULL,
                "renter_id" uuid NOT NULL,
                "provider_id" uuid NOT NULL,
                "status" "public"."booking_status" NOT NULL DEFAULT 'REQUESTED',
                "start_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "end_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "pricing_unit" character varying(5) NOT NULL,
                "unit_count" integer NOT NULL,
                "unit_price" numeric(14, 2) NOT NULL,
                "rental_amount" numeric(14, 2) NOT NULL,
                "fees_amount" numeric(14, 2) NOT NULL,
                "total_amount" numeric(14, 2) NOT NULL,
                "deposit_amount" numeric(14, 2),
                "currency" character(3) NOT NULL DEFAULT 'PHP',
                "fees" jsonb NOT NULL DEFAULT '[]',
                "contact_name" character varying(100) NOT NULL,
                "contact_phone" character varying(30) NOT NULL,
                "contact_email" character varying(254) NOT NULL,
                "details" jsonb NOT NULL DEFAULT '{}',
                "special_requests" character varying(500),
                "payment_method" "public"."payment_method" NOT NULL DEFAULT 'PAY_AT_PICKUP',
                CONSTRAINT "UQ_d7eca65f0a4d442ec4491f2f804" UNIQUE ("reference"),
                CONSTRAINT "bookings_pricing_unit_chk" CHECK (pricing_unit IN ('hour', 'day', 'week', 'month')),
                CONSTRAINT "bookings_unit_count_chk" CHECK (unit_count >= 1),
                CONSTRAINT "bookings_money_chk" CHECK (
                    unit_price >= 0
                    AND rental_amount >= 0
                    AND fees_amount >= 0
                    AND total_amount >= 0
                    AND coalesce(deposit_amount, 0) >= 0
                ),
                CONSTRAINT "bookings_period_chk" CHECK (end_at > start_at),
                CONSTRAINT "PK_bee6805982cc1e248e94ce94957" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "bookings_provider_idx" ON "bookings" ("provider_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE INDEX "bookings_renter_idx" ON "bookings" ("renter_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE INDEX "bookings_listing_period_idx" ON "bookings" ("listing_id", "start_at", "end_at")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."booking_field_type" AS ENUM('TEXT', 'NUMBER', 'SELECT', 'BOOLEAN', 'TIME')
        `);
    await queryRunner.query(`
            CREATE TABLE "category_booking_fields" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "category_id" uuid NOT NULL,
                "key" character varying(40) NOT NULL,
                "section" character varying(40) NOT NULL,
                "label" character varying(80) NOT NULL,
                "type" "public"."booking_field_type" NOT NULL,
                "is_required" boolean NOT NULL DEFAULT false,
                "required_when" jsonb,
                "options" jsonb,
                "min" integer,
                "max" integer,
                "placeholder" character varying(80),
                "help" character varying(200),
                "sort_order" integer NOT NULL DEFAULT '0',
                CONSTRAINT "PK_9760c30c35d11421cb1b453686a" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "category_booking_fields_category_key_uq" ON "category_booking_fields" ("category_id", "key")
        `);
    await queryRunner.query(`
            ALTER TABLE "bookings"
            ADD CONSTRAINT "FK_4514952fd3af4b4fd051e378859" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "bookings"
            ADD CONSTRAINT "FK_e07219081e6d5459db80152f30a" FOREIGN KEY ("renter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "bookings"
            ADD CONSTRAINT "FK_aae90d7b26a7414deb4029ca1b3" FOREIGN KEY ("provider_id") REFERENCES "provider_profiles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "category_booking_fields"
            ADD CONSTRAINT "FK_2d4dd8631d8c209dca019387ee2" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "category_booking_fields" DROP CONSTRAINT "FK_2d4dd8631d8c209dca019387ee2"
        `);
    await queryRunner.query(`
            ALTER TABLE "bookings" DROP CONSTRAINT "FK_aae90d7b26a7414deb4029ca1b3"
        `);
    await queryRunner.query(`
            ALTER TABLE "bookings" DROP CONSTRAINT "FK_e07219081e6d5459db80152f30a"
        `);
    await queryRunner.query(`
            ALTER TABLE "bookings" DROP CONSTRAINT "FK_4514952fd3af4b4fd051e378859"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."category_booking_fields_category_key_uq"
        `);
    await queryRunner.query(`
            DROP TABLE "category_booking_fields"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."booking_field_type"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."bookings_listing_period_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."bookings_renter_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."bookings_provider_idx"
        `);
    await queryRunner.query(`
            DROP TABLE "bookings"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."payment_method"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."booking_status"
        `);
  }
}
