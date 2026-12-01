import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Links a provider profile to the owner account that manages it (one profile per account), so
 * owners can create their profile and listings. Demo profiles keep a null owner. Generated from
 * the entities with migration:generate.
 */

export class AddProviderProfileOwner1796110608033 implements MigrationInterface {
  name = 'AddProviderProfileOwner1796110608033';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "provider_profiles"
            ADD "user_id" uuid
        `);
    await queryRunner.query(`
            ALTER TABLE "provider_profiles"
            ADD CONSTRAINT "UQ_5d1880ed16ff13ea6fd9bca019d" UNIQUE ("user_id")
        `);
    await queryRunner.query(`
            ALTER TABLE "provider_profiles"
            ADD CONSTRAINT "FK_5d1880ed16ff13ea6fd9bca019d" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "provider_profiles" DROP CONSTRAINT "FK_5d1880ed16ff13ea6fd9bca019d"
        `);
    await queryRunner.query(`
            ALTER TABLE "provider_profiles" DROP CONSTRAINT "UQ_5d1880ed16ff13ea6fd9bca019d"
        `);
    await queryRunner.query(`
            ALTER TABLE "provider_profiles" DROP COLUMN "user_id"
        `);
  }
}
