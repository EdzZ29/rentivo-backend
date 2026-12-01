import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Catalog schema (feature 002, data-model.md): categories, attribute definitions, provider
 * profiles, listings and their images/fees/policies. Drafted with migration:generate from the
 * entities, then edited by hand for what decorators cannot express: GIN indexes, the composite
 * FK keeping a subcategory inside its category, and environment-independent generated-column
 * metadata.
 */
export class CreateCatalog1795752539569 implements MigrationInterface {
  name = 'CreateCatalog1795752539569';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "typeorm_metadata" (
                "type" character varying NOT NULL,
                "database" character varying,
                "schema" character varying,
                "table" character varying,
                "name" character varying,
                "value" text
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "categories" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "parent_id" uuid,
                "slug" character varying(80) NOT NULL,
                "name" character varying(80) NOT NULL,
                "description" character varying(240),
                "icon_key" character varying(40) NOT NULL,
                "sort_order" integer NOT NULL DEFAULT '0',
                "is_active" boolean NOT NULL DEFAULT true,
                CONSTRAINT "UQ_420d9f679d41281f282f5bc7d09" UNIQUE ("slug"),
                CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "categories_parent_order_idx" ON "categories" ("parent_id", "sort_order")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."attribute_type" AS ENUM(
                'SINGLE_SELECT',
                'MULTI_SELECT',
                'NUMBER',
                'BOOLEAN',
                'TEXT'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "category_attributes" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "category_id" uuid NOT NULL,
                "key" character varying(40) NOT NULL,
                "label" character varying(60) NOT NULL,
                "type" "public"."attribute_type" NOT NULL,
                "options" jsonb,
                "unit" character varying(20),
                "is_filterable" boolean NOT NULL DEFAULT false,
                "show_on_card" boolean NOT NULL DEFAULT false,
                "sort_order" integer NOT NULL DEFAULT '0',
                CONSTRAINT "PK_f58b128e30a1ad029b32fb79624" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "category_attributes_category_key_uq" ON "category_attributes" ("category_id", "key")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."provider_type" AS ENUM('INDIVIDUAL', 'BUSINESS')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."provider_status" AS ENUM('ACTIVE', 'SUSPENDED')
        `);
    await queryRunner.query(
      `
            INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value")
            VALUES (current_database(), $1, $2, $3, $4, $5)
        `,
      [
        'public',
        'provider_profiles',
        'GENERATED_COLUMN',
        'search_vector',
        "setweight(to_tsvector('simple', coalesce(display_name, '')), 'A')",
      ],
    );
    await queryRunner.query(`
            CREATE TABLE "provider_profiles" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "slug" character varying(100) NOT NULL,
                "type" "public"."provider_type" NOT NULL,
                "display_name" character varying(100) NOT NULL,
                "bio" character varying(500),
                "city" character varying(80) NOT NULL,
                "avatar_path" character varying(255),
                "is_verified" boolean NOT NULL DEFAULT false,
                "status" "public"."provider_status" NOT NULL DEFAULT 'ACTIVE',
                "member_since" date NOT NULL,
                "response_time_label" character varying(40),
                "is_demo" boolean NOT NULL DEFAULT false,
                "search_vector" tsvector GENERATED ALWAYS AS (
                    setweight(
                        to_tsvector('simple', coalesce(display_name, '')),
                        'A'
                    )
                ) STORED NOT NULL,
                CONSTRAINT "UQ_a6ea0336a25dc54b2acbc35aae2" UNIQUE ("slug"),
                CONSTRAINT "PK_0197ced76e32133df96a97168df" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "provider_profiles_verified_status_idx" ON "provider_profiles" ("is_verified", "status")
        `);
    await queryRunner.query(`
            CREATE TABLE "listing_images" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "listing_id" uuid NOT NULL,
                "path" character varying(255) NOT NULL,
                "alt_text" character varying(200),
                "width" integer,
                "height" integer,
                "position" integer NOT NULL,
                CONSTRAINT "PK_2abb5c9d795f27dbc4b10ced9dc" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "listing_images_position_uq" ON "listing_images" ("listing_id", "position")
        `);
    await queryRunner.query(`
            CREATE TABLE "listing_policies" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "listing_id" uuid NOT NULL,
                "text" character varying(300) NOT NULL,
                "position" integer NOT NULL,
                CONSTRAINT "PK_81e3b09cff9d0a472b7e647f2d6" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "listing_policies_position_uq" ON "listing_policies" ("listing_id", "position")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."listing_status" AS ENUM(
                'DRAFT',
                'PENDING_REVIEW',
                'PUBLISHED',
                'ARCHIVED'
            )
        `);
    await queryRunner.query(
      `
            INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value")
            VALUES (current_database(), $1, $2, $3, $4, $5)
        `,
      [
        'public',
        'listings',
        'GENERATED_COLUMN',
        'search_vector',
        "setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(area, '') || ' ' || coalesce(city, '')), 'B') || setweight(to_tsvector('simple', coalesce(description, '')), 'C')",
      ],
    );
    await queryRunner.query(`
            CREATE TABLE "listings" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "provider_id" uuid NOT NULL,
                "category_id" uuid NOT NULL,
                "subcategory_id" uuid,
                "slug" character varying(140) NOT NULL,
                "title" character varying(120) NOT NULL,
                "description" text NOT NULL,
                "attributes" jsonb NOT NULL DEFAULT '{}',
                "price_hour" numeric(14, 2),
                "price_day" numeric(14, 2),
                "price_week" numeric(14, 2),
                "price_month" numeric(14, 2),
                "currency" character(3) NOT NULL DEFAULT 'PHP',
                "deposit_amount" numeric(14, 2),
                "min_duration_hours" integer,
                "max_duration_hours" integer,
                "city" character varying(80) NOT NULL,
                "area" character varying(80) NOT NULL,
                "latitude" numeric(9, 6) NOT NULL,
                "longitude" numeric(9, 6) NOT NULL,
                "status" "public"."listing_status" NOT NULL DEFAULT 'DRAFT',
                "is_featured" boolean NOT NULL DEFAULT false,
                "units_available" integer NOT NULL DEFAULT '1',
                "is_available_now" boolean NOT NULL DEFAULT true,
                "rating_avg" numeric(3, 2) NOT NULL DEFAULT '0',
                "review_count" integer NOT NULL DEFAULT '0',
                "published_at" TIMESTAMP WITH TIME ZONE,
                "is_demo" boolean NOT NULL DEFAULT false,
                "search_vector" tsvector GENERATED ALWAYS AS (
                    setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(
                        to_tsvector(
                            'simple',
                            coalesce(area, '') || ' ' || coalesce(city, '')
                        ),
                        'B'
                    ) || setweight(
                        to_tsvector('simple', coalesce(description, '')),
                        'C'
                    )
                ) STORED NOT NULL,
                CONSTRAINT "UQ_23a9f6b054ab6ba43132dfec40c" UNIQUE ("slug"),
                CONSTRAINT "listings_published_at_chk" CHECK (
                    status <> 'PUBLISHED'
                    OR published_at IS NOT NULL
                ),
                CONSTRAINT "listings_slug_chk" CHECK (
                    slug NOT IN ('featured', 'recommended', 'recent', 'search')
                ),
                CONSTRAINT "listings_units_chk" CHECK (units_available >= 0),
                CONSTRAINT "listings_coordinates_chk" CHECK (
                    latitude BETWEEN -90 AND 90
                    AND longitude BETWEEN -180 AND 180
                ),
                CONSTRAINT "listings_duration_chk" CHECK (
                    (
                        min_duration_hours IS NULL
                        OR min_duration_hours >= 1
                    )
                    AND (
                        max_duration_hours IS NULL
                        OR min_duration_hours IS NULL
                        OR max_duration_hours >= min_duration_hours
                    )
                ),
                CONSTRAINT "listings_rating_chk" CHECK (
                    rating_avg >= 0
                    AND rating_avg <= 5
                    AND review_count >= 0
                ),
                CONSTRAINT "listings_money_non_negative_chk" CHECK (
                    coalesce(price_hour, 0) >= 0
                    AND coalesce(price_day, 0) >= 0
                    AND coalesce(price_week, 0) >= 0
                    AND coalesce(price_month, 0) >= 0
                    AND coalesce(deposit_amount, 0) >= 0
                ),
                CONSTRAINT "listings_price_present_chk" CHECK (
                    num_nonnulls(price_hour, price_day, price_week, price_month) >= 1
                ),
                CONSTRAINT "PK_520ecac6c99ec90bcf5a603cdcb" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "listings_city_idx" ON "listings" ("city")
        `);
    await queryRunner.query(`
            CREATE INDEX "listings_subcategory_idx" ON "listings" ("subcategory_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "listings_provider_idx" ON "listings" ("provider_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "listings_location_idx" ON "listings" ("latitude", "longitude")
        `);
    await queryRunner.query(`
            CREATE INDEX "listings_featured_idx" ON "listings" ("is_featured")
            WHERE is_featured
                AND status = 'PUBLISHED'
                AND deleted_at IS NULL
        `);
    await queryRunner.query(`
            CREATE INDEX "listings_price_hour_idx" ON "listings" ("price_hour")
            WHERE status = 'PUBLISHED'
                AND deleted_at IS NULL
        `);
    await queryRunner.query(`
            CREATE INDEX "listings_price_day_idx" ON "listings" ("price_day")
            WHERE status = 'PUBLISHED'
                AND deleted_at IS NULL
        `);
    await queryRunner.query(`
            CREATE INDEX "listings_public_idx" ON "listings" ("category_id", "published_at")
            WHERE status = 'PUBLISHED'
                AND deleted_at IS NULL
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."fee_charge_type" AS ENUM('ONE_TIME', 'PER_UNIT')
        `);
    await queryRunner.query(`
            CREATE TABLE "listing_fees" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "listing_id" uuid NOT NULL,
                "name" character varying(60) NOT NULL,
                "amount" numeric(14, 2) NOT NULL,
                "charge_type" "public"."fee_charge_type" NOT NULL,
                "sort_order" integer NOT NULL DEFAULT '0',
                CONSTRAINT "listing_fees_amount_chk" CHECK (amount >= 0),
                CONSTRAINT "PK_b22770a73c5e31803c311a9e687" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "categories"
            ADD CONSTRAINT "FK_88cea2dc9c31951d06437879b40" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "category_attributes"
            ADD CONSTRAINT "FK_55050a8a1b2d2f5202f226d4ac1" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "listing_images"
            ADD CONSTRAINT "FK_94041359df3c1b14c4420808d16" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "listing_policies"
            ADD CONSTRAINT "FK_9c83a5a9df436ec6711614dfe7e" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "listings"
            ADD CONSTRAINT "FK_7a834ee96255697ce10c9892d14" FOREIGN KEY ("provider_id") REFERENCES "provider_profiles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "listings"
            ADD CONSTRAINT "FK_9315deed3e8f6d9171c23131418" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "listing_fees"
            ADD CONSTRAINT "FK_851f5ff20a093d02db91178cf20" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    // --- Hand-written additions ---------------------------------------------------------
    // Full-text and attribute filters (research R3, R4).
    await queryRunner.query(
      `CREATE INDEX "listings_search_vector_idx" ON "listings" USING GIN ("search_vector")`,
    );
    await queryRunner.query(
      `CREATE INDEX "listings_attributes_idx" ON "listings" USING GIN ("attributes" jsonb_path_ops)`,
    );
    await queryRunner.query(
      `CREATE INDEX "provider_profiles_search_vector_idx" ON "provider_profiles" USING GIN ("search_vector")`,
    );
    // A subcategory must belong to the listing's category (data-model.md listings.subcategory_id).
    await queryRunner.query(
      `ALTER TABLE "categories" ADD CONSTRAINT "categories_id_parent_uq" UNIQUE ("id", "parent_id")`,
    );
    await queryRunner.query(`
            ALTER TABLE "listings"
            ADD CONSTRAINT "listings_subcategory_in_category_fk" FOREIGN KEY ("subcategory_id", "category_id")
            REFERENCES "categories"("id", "parent_id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "listings" DROP CONSTRAINT "listings_subcategory_in_category_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "categories" DROP CONSTRAINT "categories_id_parent_uq"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."provider_profiles_search_vector_idx"`,
    );
    await queryRunner.query(`DROP INDEX "public"."listings_attributes_idx"`);
    await queryRunner.query(`DROP INDEX "public"."listings_search_vector_idx"`);
    await queryRunner.query(`
            ALTER TABLE "listing_fees" DROP CONSTRAINT "FK_851f5ff20a093d02db91178cf20"
        `);
    await queryRunner.query(`
            ALTER TABLE "listings" DROP CONSTRAINT "FK_9315deed3e8f6d9171c23131418"
        `);
    await queryRunner.query(`
            ALTER TABLE "listings" DROP CONSTRAINT "FK_7a834ee96255697ce10c9892d14"
        `);
    await queryRunner.query(`
            ALTER TABLE "listing_policies" DROP CONSTRAINT "FK_9c83a5a9df436ec6711614dfe7e"
        `);
    await queryRunner.query(`
            ALTER TABLE "listing_images" DROP CONSTRAINT "FK_94041359df3c1b14c4420808d16"
        `);
    await queryRunner.query(`
            ALTER TABLE "category_attributes" DROP CONSTRAINT "FK_55050a8a1b2d2f5202f226d4ac1"
        `);
    await queryRunner.query(`
            ALTER TABLE "categories" DROP CONSTRAINT "FK_88cea2dc9c31951d06437879b40"
        `);
    await queryRunner.query(`
            DROP TABLE "listing_fees"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."fee_charge_type"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listings_public_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listings_price_day_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listings_price_hour_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listings_featured_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listings_location_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listings_provider_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listings_subcategory_idx"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listings_city_idx"
        `);
    await queryRunner.query(`
            DROP TABLE "listings"
        `);
    await queryRunner.query(
      `
            DELETE FROM "typeorm_metadata"
            WHERE "type" = $1
                AND "name" = $2
                AND "database" = current_database()
                AND "schema" = $3
                AND "table" = $4
        `,
      ['GENERATED_COLUMN', 'search_vector', 'public', 'listings'],
    );
    await queryRunner.query(`
            DROP TYPE "public"."listing_status"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listing_policies_position_uq"
        `);
    await queryRunner.query(`
            DROP TABLE "listing_policies"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."listing_images_position_uq"
        `);
    await queryRunner.query(`
            DROP TABLE "listing_images"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."provider_profiles_verified_status_idx"
        `);
    await queryRunner.query(`
            DROP TABLE "provider_profiles"
        `);
    await queryRunner.query(
      `
            DELETE FROM "typeorm_metadata"
            WHERE "type" = $1
                AND "name" = $2
                AND "database" = current_database()
                AND "schema" = $3
                AND "table" = $4
        `,
      ['GENERATED_COLUMN', 'search_vector', 'public', 'provider_profiles'],
    );
    await queryRunner.query(`
            DROP TYPE "public"."provider_status"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."provider_type"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."category_attributes_category_key_uq"
        `);
    await queryRunner.query(`
            DROP TABLE "category_attributes"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."attribute_type"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."categories_parent_order_idx"
        `);
    await queryRunner.query(`
            DROP TABLE "categories"
        `);
  }
}
