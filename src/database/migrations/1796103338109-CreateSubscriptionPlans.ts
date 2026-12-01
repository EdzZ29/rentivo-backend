import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Partner plans (hybrid commission + subscription model, master spec §11): pricing, commission
 * per completed booking and features per plan. Generated from the entity with migration:generate;
 * the CHECK and self-referencing foreign key are added by hand.
 */

export class CreateSubscriptionPlans1796103338109 implements MigrationInterface {
  name = 'CreateSubscriptionPlans1796103338109';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TYPE "public"."billing_period" AS ENUM('MONTH')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."plan_status" AS ENUM('AVAILABLE', 'COMING_SOON', 'RETIRED')
        `);
    await queryRunner.query(`
            CREATE TABLE "subscription_plans" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "code" character varying(40) NOT NULL,
                "name" character varying(60) NOT NULL,
                "tagline" character varying(120) NOT NULL,
                "sort_order" integer NOT NULL,
                "price_amount" numeric(14, 2),
                "currency" character(3) NOT NULL DEFAULT 'PHP',
                "billing_period" "public"."billing_period" NOT NULL DEFAULT 'MONTH',
                "commission_rate" numeric(7, 4),
                "includes_plan_code" character varying(40),
                "features" jsonb NOT NULL DEFAULT '[]'::jsonb,
                "status" "public"."plan_status" NOT NULL DEFAULT 'COMING_SOON',
                "is_recommended" boolean NOT NULL DEFAULT false,
                CONSTRAINT "UQ_2d2df70a81d37c893ef216caf8a" UNIQUE ("code"),
                CONSTRAINT "PK_9ab8fe6918451ab3d0a4fb6bb0c" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "subscription_plans_status_sort_idx" ON "subscription_plans" ("status", "sort_order")
        `);
    // Guards the entity can't declare: sane money and rates, and "includes" names a real plan.
    await queryRunner.query(`
            ALTER TABLE "subscription_plans"
                ADD CONSTRAINT "subscription_plans_price_chk" CHECK ("price_amount" IS NULL OR "price_amount" >= 0),
                ADD CONSTRAINT "subscription_plans_commission_chk" CHECK ("commission_rate" IS NULL OR ("commission_rate" >= 0 AND "commission_rate" <= 100)),
                ADD CONSTRAINT "subscription_plans_includes_fk" FOREIGN KEY ("includes_plan_code") REFERENCES "subscription_plans" ("code") ON UPDATE CASCADE ON DELETE SET NULL
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "subscription_plans"
                DROP CONSTRAINT "subscription_plans_includes_fk",
                DROP CONSTRAINT "subscription_plans_commission_chk",
                DROP CONSTRAINT "subscription_plans_price_chk"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."subscription_plans_status_sort_idx"
        `);
    await queryRunner.query(`
            DROP TABLE "subscription_plans"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."plan_status"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."billing_period"
        `);
  }
}
