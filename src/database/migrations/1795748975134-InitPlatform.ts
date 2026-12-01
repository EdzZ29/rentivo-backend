import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Baseline for every later migration (research R5):
 * - pgcrypto: gen_random_uuid() for UUID primary keys (built into PG 13+, kept for clarity).
 * - btree_gist: lets the bookings feature add exclusion constraints that make overlapping
 *   reservations impossible at the database level (constitution III).
 * Both are "trusted" extensions on PostgreSQL 13+, so the database owner can create them.
 */
export class InitPlatform1795748975134 implements MigrationInterface {
  name = 'InitPlatform1795748975134';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "btree_gist"');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // RESTRICT (the default): fails instead of silently dropping objects that depend on them.
    await queryRunner.query('DROP EXTENSION IF EXISTS "btree_gist"');
    await queryRunner.query('DROP EXTENSION IF EXISTS "pgcrypto"');
  }
}
