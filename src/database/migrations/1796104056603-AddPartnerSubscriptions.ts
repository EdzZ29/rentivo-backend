import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The plan each owner (PROVIDER) is on, chosen at sign-up. Commission is contractual: the rate in
 * the signed partner agreement is stored here. Records when the owner acknowledged the commission
 * and agreement terms. Generated from the entities with migration:generate.
 */

export class AddPartnerSubscriptions1796104056603 implements MigrationInterface {
  name = 'AddPartnerSubscriptions1796104056603';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TYPE "public"."partner_subscription_status" AS ENUM('PENDING_AGREEMENT', 'ACTIVE', 'CANCELLED')
        `);
    await queryRunner.query(`
            CREATE TABLE "partner_subscriptions" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "user_id" uuid NOT NULL,
                "plan_id" uuid NOT NULL,
                "status" "public"."partner_subscription_status" NOT NULL DEFAULT 'PENDING_AGREEMENT',
                "terms_acknowledged_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "agreed_commission_rate" numeric(7, 4),
                "agreement_signed_at" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "partner_subscriptions_agreed_rate_chk" CHECK ("agreed_commission_rate" IS NULL OR ("agreed_commission_rate" >= 0 AND "agreed_commission_rate" <= 100)),
                CONSTRAINT "REL_c1ada708125a270807b0b3cdb7" UNIQUE ("user_id"),
                CONSTRAINT "PK_30295a1d31ac37ed8fee5f2dd9d" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "partner_subscriptions"
            ADD CONSTRAINT "FK_c1ada708125a270807b0b3cdb79" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "partner_subscriptions"
            ADD CONSTRAINT "FK_36e4e3bf660187aec07beca9c9f" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "partner_subscriptions" DROP CONSTRAINT "FK_36e4e3bf660187aec07beca9c9f"
        `);
    await queryRunner.query(`
            ALTER TABLE "partner_subscriptions" DROP CONSTRAINT "FK_c1ada708125a270807b0b3cdb79"
        `);
    await queryRunner.query(`
            DROP TABLE "partner_subscriptions"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."partner_subscription_status"
        `);
  }
}
