import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Opens the Professional and Premium partner plans. Their monthly fee and every plan's commission
 * rate are set out in each partner's signed agreement (contractual documents), so prices stay
 * null and commission rates are not published by the API.
 */
export class OpenPaidPartnerPlans1796104056604 implements MigrationInterface {
  name = 'OpenPaidPartnerPlans1796104056604';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "subscription_plans" SET "status" = 'AVAILABLE', "updated_at" = now() WHERE "code" IN ('professional', 'premium')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "subscription_plans" SET "status" = 'COMING_SOON', "updated_at" = now() WHERE "code" IN ('professional', 'premium')`,
    );
  }
}
