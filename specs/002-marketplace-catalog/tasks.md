---

description: "Task list for 002-marketplace-catalog"
---

# Tasks: Marketplace Catalog

**Input**: Design documents from `specs/002-marketplace-catalog/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/openapi.yaml](contracts/openapi.yaml),
[quickstart.md](quickstart.md)

**Tests**: Required — success criteria SC-002…SC-006 are verified by automated tests and a
benchmark, and constitution VI mandates real-PostgreSQL tests for visibility and correctness. Write
each story's tests first and confirm they fail.

**Organization**: grouped by user story; paths relative to `rentivo-backend/` unless they start
with `../`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallelizable (different files, no dependency on incomplete tasks)
- **[Story]**: US1–US5 from spec.md

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: configuration, static media, query parsing, demo image files

- [X] T001 Add `PUBLIC_BASE_URL` (http(s) URL, default `http://localhost:4000`) and `MEDIA_ROOT` (default `storage/public`) to `EnvironmentVariables` in src/config/environment.ts, `AppConfig.media` in src/config/app-config.ts, .env.example and .env.test.example; extend src/config/environment.spec.ts for both keys
- [X] T002 [P] Copy the 13 distinct car photos from ../rentivo-frontend/public/car/ to storage/public/demo/cars/ with URL-safe names (`toyota-vios.webp` once — the four `toyota-vios-*` files are byte-identical — `toyota-avanza.webp`, `toyota-innova.webp`, `toyota-fortuner.webp`, `toyota-hilux.webp`, `toyota-hiace-commuter.webp`, `toyota-hiace-gl-grandia.webp`, `mitsubishi-montero-sport.webp`, `mitsubishi-triton.webp`, `nissan-livina.webp`, `nissan-navara-ve.webp`, `nissan-terra.webp`, `nissan-urvan.webp`) and record width/height per file in storage/public/demo/cars/README.md (source, rights note from research R11)
- [X] T003 [P] Create flat solid-color SVG illustrations (no gradients) for non-car demo listings in storage/public/demo/illustrations/ (scooter, camera, drone, action camera, condo, room, house, office, drill, speaker, party tent, kayak, bicycle, laptop, gadget, guitar, sofa, boat, generic box) — at least one per demo category other than cars
- [X] T004 Add `src/common/media/media-url.ts` (`mediaUrl(path, config)` → absolute URL under `${PUBLIC_BASE_URL}/media/`, rejects `..` and absolute paths) with unit tests in src/common/media/media-url.spec.ts
- [X] T005 Serve `/media/*` read-only from `AppConfig.media.root` in `configureApp()` (src/app.setup.ts) with `useStaticAssets` (`index: false`, `dotfiles: 'deny'`, `Cache-Control: public, max-age=86400`), `Cross-Origin-Resource-Policy: cross-origin` on /media only (helmet stays `same-origin` elsewhere), and let `/media/` pass src/common/middleware/outside-api-not-found.middleware.ts; set `app.set('query parser', 'extended')` (research R8, R11)
- [X] T006 [P] Add `@CacheControl(value)` decorator + interceptor in src/common/http/cache-control.decorator.ts (sets the header on 2xx only) with a unit test in src/common/http/cache-control.decorator.spec.ts

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: schema, entities, platform categories, visibility rule, demo data load

**⚠️ CRITICAL**: no user story can start until this phase is complete

- [X] T007 [P] Create `Category` and `CategoryAttribute` entities in src/modules/categories/entities/category.entity.ts and category-attribute.entity.ts (data-model.md categories.parent_id, categories.slug, categories.name, categories.description, categories.icon_key, categories.sort_order, categories.is_active; category_attributes.category_id, category_attributes.key, category_attributes.label, category_attributes.type, category_attributes.options, category_attributes.unit, category_attributes.is_filterable, category_attributes.show_on_card, category_attributes.sort_order)
- [X] T008 [P] Create `ProviderProfile` entity in src/modules/providers/entities/provider-profile.entity.ts (data-model.md provider_profiles.slug, provider_profiles.type, provider_profiles.display_name, provider_profiles.bio, provider_profiles.city, provider_profiles.avatar_path, provider_profiles.is_verified, provider_profiles.status, provider_profiles.member_since, provider_profiles.response_time_label, provider_profiles.is_demo, provider_profiles.search_vector)
- [X] T009 [P] Create `Listing`, `ListingImage`, `ListingFee`, `ListingPolicy` entities in src/modules/listings/entities/ (data-model.md listings.provider_id, listings.category_id, listings.subcategory_id, listings.slug, listings.title, listings.description, listings.attributes, listings.price_hour, listings.price_day, listings.price_week, listings.price_month, listings.currency, listings.deposit_amount, listings.min_duration_hours, listings.max_duration_hours, listings.city, listings.area, listings.latitude, listings.longitude, listings.status, listings.is_featured, listings.units_available, listings.is_available_now, listings.rating_avg, listings.review_count, listings.published_at, listings.is_demo, listings.search_vector, listings.deleted_at; listing_images.listing_id, listing_images.path, listing_images.alt_text, listing_images.width, listing_images.height, listing_images.position; listing_fees.listing_id, listing_fees.name, listing_fees.amount, listing_fees.charge_type, listing_fees.sort_order; listing_policies.listing_id, listing_policies.text, listing_policies.position) using `@MoneyColumn()` for money and `SoftDeletableEntity` for listings
- [X] T010 Write the `CreateCatalog` migration in src/database/migrations/<ts>-CreateCatalog.ts by hand (not generated): enums, tables, FKs (RESTRICT/CASCADE as in data-model.md), CHECKs (at least one price, non-negative money, rating 0–5, max ≥ min duration, latitude/longitude ranges, reserved slugs, published_at required when PUBLISHED), generated `search_vector` columns, the composite FK that keeps a subcategory inside its category (`UNIQUE (id, parent_id)` on categories and FK `(subcategory_id, category_id) → categories(id, parent_id)` — data-model.md listings.subcategory_id), unique constraints and every index listed in data-model.md; `down()` drops in reverse order (depends on T007–T009)
- [X] T011 Write the `SeedCategories` data migration in src/database/migrations/<ts>-SeedCategories.ts: the 16 categories from data-model.md (fixed UUIDs, slugs, icon keys, order), vehicle subcategories, and attribute definitions per category; `down()` deletes only those fixed IDs (research R13)
- [X] T012 Extend test/database.e2e-spec.ts: migrations still apply/revert/re-apply from an empty database with the new migrations; after migration there are exactly 16 active top-level categories (FR-003)
- [X] T013 Create module skeletons wired into src/app.module.ts: src/modules/categories/categories.module.ts, src/modules/providers/providers.module.ts, src/modules/listings/listings.module.ts (TypeOrmModule.forFeature, exported read services)
- [X] T014 Implement the single public-visibility rule in src/modules/listings/listing-visibility.ts (`PUBLISHED`, not deleted, active category, active provider — research R10) with a unit test on the generated SQL/parameters in src/modules/listings/listing-visibility.spec.ts
- [X] T015 [P] Write the demo manifest in src/modules/demo-data/manifest/ (providers.ts, listings.ts, images.ts): ≥ 12 providers (individual/business, verified/unverified, one SUSPENDED), ≥ 60 PUBLISHED listings across ≥ 12 categories and the 6 cities of research R12, the 13 car listings using the T002 photos with descriptive alt text, the rest using T003 illustrations; plus a few DRAFT/ARCHIVED listings; realistic PHP prices, attributes valid for each category's definitions; provider `avatar_path` left null (clients show initials — data-model.md provider_profiles.avatar_path)
- [X] T016 Implement src/common/text/slug.ts (kebab-case, 6-char base36 suffix for listings, reserved words refused — research R9; data-model.md listings.slug) and `DemoDataService.seed()` in src/modules/demo-data/demo-data.service.ts: deterministic UUID v5 ids from slugs, upserts in one transaction, `is_demo = true`, attribute values validated against category definitions before insert; plus src/modules/demo-data/demo-data.module.ts and src/modules/demo-data/demo-data.cli.ts (`seed` | `reset` [`--force-production`]) run as a standalone application context; npm scripts `demo:seed` / `demo:reset` via scripts/demo-data.mjs (builds, then runs dist with `ENV_FILE` like scripts/migration.mjs)
- [X] T017 Seed demo data in the e2e global setup (test/setup/global-setup.ts) after migrations, so every catalog e2e file starts from the same data

**Checkpoint**: schema migrated, 16 categories present, demo data loads; stories can start.

---

## Phase 3: User Story 1 — Browse categories and search listings (Priority: P1) 🎯 MVP

**Goal**: categories endpoint and full search with filters, sort, pagination and facets.

**Independent Test**: quickstart scenarios 1–7.

### Tests for User Story 1 ⚠️

- [X] T018 [P] [US1] Unit tests for keyword sanitizing → prefix tsquery in src/modules/listings/search/keyword-query.spec.ts (punctuation, SQL-looking input, unicode letters, empty after sanitizing, > 100 chars rejected upstream)
- [X] T019 [P] [US1] Unit tests for attribute filter parsing/validation in src/modules/listings/search/attribute-filters.spec.ts (single/multi `a,b`, number `5..7`, `..7`, `5..`, boolean, unknown key → `UNKNOWN_FIELD` on `attr.<key>`, non-filterable key, invalid option, attr without category → `INVALID_COMBINATION`)
- [X] T020 [P] [US1] Unit tests for `SearchListingsQueryDto` + cross-field rules in src/modules/listings/search/search-listings.query.dto.spec.ts (defaults, unit enum, minPrice ≤ maxPrice, lat/lng together, sort=distance needs lat/lng, radiusKm without lat/lng → 422 `INVALID_COMBINATION` on `radiusKm`, radius bounds, subcategory needs category, unknown params rejected)
- [X] T021 [P] [US1] Unit tests for the histogram/bucket math and card subtitle/badge mapping in src/modules/listings/search/facets.spec.ts and src/modules/listings/listing-card.mapper.spec.ts; slug generation (kebab-case, unique suffix on equal titles, reserved words refused) in src/common/text/slug.spec.ts; and an access-declaration test in src/modules/catalog-public-access.spec.ts asserting `IS_PUBLIC_KEY` metadata on CategoriesController, ListingsController, LocationsController and ProvidersController (constitution IV)
- [X] T022 [P] [US1] Categories e2e in test/catalog/categories.e2e-spec.ts: 16 categories in order, subcategories, attributes (only `is_filterable` flagged as filterable), `listingCount`, `?sort=popular`, inactive category hidden, `Cache-Control` header (FR-001–FR-004)
- [X] T023 [P] [US1] Search e2e in test/catalog/search.e2e-spec.ts: every filter, unit "any" fallback, sorts, distance + radius, keyword relevance (title before description), facets ignore their own filter, pagination across all pages has no repeats/gaps, results match a reference calculation over the demo manifest (SC-004), hidden listings never returned (SC-003) — including after deactivating a demo category (its listings vanish from search and detail; restore it afterwards), money format exact (SC-006), 422 cases (spec US1 scenarios 1–8)

### Implementation for User Story 1

- [X] T024 [P] [US1] Implement `CategoriesService` (active tree, inherited attributes, counts of visible listings, popular sort) and `CategoriesController` (`GET /categories`, `GET /categories/:idOrSlug`, `@Public()`, `@CacheControl('public, max-age=60')`, Swagger) with response DTOs in src/modules/categories/ (data-model.md category_attributes.options, category_attributes.is_filterable)
- [X] T025 [P] [US1] Implement src/modules/listings/search/keyword-query.ts (research R4)
- [X] T026 [P] [US1] Implement src/modules/listings/search/search-listings.query.dto.ts (contract `searchListings` parameters; `@Type(() => Number)`, `@ValidateIf`, page/pageSize from `PaginationQueryDto`) and cross-field validation raising `ValidationProblemException` with `INVALID_COMBINATION`
- [X] T027 [US1] Implement src/modules/listings/search/attribute-filters.ts: validate `attr` against the category's filterable definitions (data-model.md category_attributes.type, category_attributes.options) and produce parameterized conditions (research R3, R7) (depends on T024)
- [X] T028 [US1] Implement src/modules/listings/search/listing-search.builder.ts: visibility (T014), category/subcategory/city, bounding box + haversine radius and distance, unit price expression (`COALESCE` for any — data-model.md listings.price_day, listings.price_hour, listings.price_week, listings.price_month), price range in whole pesos, attribute conditions, minRating, verifiedOnly, availableNow, keyword + rank, whitelisted sorts with `id` tie-breaker, offset pagination (research R5–R7)
- [X] T029 [US1] Implement src/modules/listings/search/facets.ts: category counts without the category filter; price min/max + `width_bucket` histogram (24 buckets) without the price filter (research R6)
- [X] T030 [US1] Implement src/modules/listings/listing-card.mapper.ts: card DTO (subtitle from `show_on_card` attributes, primary image absolute URL with alt fallback to title, `Money` price + unit, approximate coordinates rounded to 3 decimals — data-model.md listings.latitude, listings.longitude — distance rounded to 10 m, provider summary, badges)
- [X] T031 [US1] Implement `ListingsService.search()` and `GET /listings` in src/modules/listings/listings.service.ts and src/modules/listings/listings.controller.ts (class-level `@Public()` on ListingsController, `@CacheControl('public, max-age=30')`, response `{ data, meta, facets }`, Swagger with `@ApiProblemResponses(422)`)

**Checkpoint**: browse/search works end to end on demo data.

---

## Phase 4: User Story 2 — View a listing in detail (Priority: P1)

**Goal**: listing detail by id or slug, similar listings.

**Independent Test**: quickstart scenarios 8–10.

### Tests for User Story 2 ⚠️

- [X] T032 [P] [US2] Detail e2e in test/catalog/detail.e2e-spec.ts: by UUID and slug, all public fields (images ordered, prices, deposit, fees, durations, policies, attributes with labels/units/displayValue, provider profile), hidden statuses and suspended provider → 404, no exact coordinates or internal fields in the body, similar listings (same category, ≤ 8, excludes itself, prefers subcategory/price) (US2 scenarios 1–4)
- [X] T033 [P] [US2] Media e2e in test/catalog/media.e2e-spec.ts: a demo car image URL from a detail response returns 200 `image/webp` with `Cross-Origin-Resource-Policy: cross-origin` and cache headers; `/media/../.env` and unknown files → 404 Problem Details; `/media/` directory listing disabled

### Implementation for User Story 2

- [X] T034 [US2] Implement src/modules/listings/listing-detail.mapper.ts (data-model.md listing_images.position, listing_images.alt_text, listing_fees.charge_type, listing_policies.position, listings.units_available, listings.is_available_now; attribute `displayValue` with option labels and units)
- [X] T035 [US2] Implement `ListingsService.findPublic(idOrSlug)` (one query + images/fees/policies batched — no N+1) and `similar()` (research R15) and routes `GET /listings/:idOrSlug`, `GET /listings/:idOrSlug/similar` (class-level `@Public()` from T031) declared after the static routes in src/modules/listings/listings.controller.ts

---

## Phase 5: User Story 3 — Landing page discovery (Priority: P2)

**Goal**: featured, recommended, recent, popular locations, popular categories.

**Independent Test**: quickstart scenario 11.

### Tests for User Story 3 ⚠️

- [X] T036 [P] [US3] Discovery e2e in test/catalog/discovery.e2e-spec.ts: `/listings/featured` (only featured, limit default 8 / max 24), `/listings/recommended` (available, Bayesian order), `/listings/recent` (published_at desc), `/locations` (city counts desc, visible listings only), `/categories?sort=popular`; reserved words never resolve as slugs (US3 scenarios 1–5)

### Implementation for User Story 3

- [X] T037 [US3] Implement `featured()`, `recommended()`, `recent()` in src/modules/listings/listings.service.ts and their routes (covered by the class-level `@Public()` of ListingsController from T031) (declared before `:idOrSlug`) in src/modules/listings/listings.controller.ts with `@CacheControl('public, max-age=60')`
- [X] T038 [P] [US3] Implement `GET /locations` in src/modules/listings/locations.controller.ts (class-level `@Public()`, `@CacheControl('public, max-age=60')`, + service method) with limit validation

---

## Phase 6: User Story 4 — Provider public profile (Priority: P2)

**Goal**: provider profile, provider listings, verified providers list.

**Independent Test**: quickstart scenario 12.

### Tests for User Story 4 ⚠️

- [X] T039 [P] [US4] Providers e2e in test/catalog/providers.e2e-spec.ts: profile by id/slug with listing count and review-weighted rating, paginated published listings only, suspended → 404, `/providers?verifiedOnly=true` only verified active providers with ≥ 1 published listing, no contact/internal fields (US4 scenarios 1–3)

### Implementation for User Story 4

- [X] T040 [US4] Implement `ProvidersService` and `ProvidersController` (class-level `@Public()`; `GET /providers`, `/providers/:idOrSlug`, `/providers/:idOrSlug/listings`) with response DTOs in src/modules/providers/ (data-model.md provider_profiles.status, provider_profiles.is_verified, provider_profiles.avatar_path via `mediaUrl`), reusing the listing card mapper and visibility rule

---

## Phase 7: User Story 5 — Load and reset demo data (Priority: P3)

**Goal**: idempotent load, safe reset, production guard.

**Independent Test**: quickstart scenarios 13–14.

### Tests for User Story 5 ⚠️

- [X] T041 [P] [US5] Demo data e2e in test/catalog/demo-data.e2e-spec.ts: seed twice → identical counts and ids; reset removes all `is_demo` providers/listings/images and nothing else (insert one non-demo provider+listing first and assert it survives); categories untouched; spawning the compiled CLI with `NODE_ENV=production` exits non-zero and writes nothing; `--force-production` is required to proceed (SC-005)

### Implementation for User Story 5

- [X] T042 [US5] Implement `DemoDataService.reset()` (single transaction, `WHERE is_demo`, children cascade) and the production guard in src/modules/demo-data/demo-data.cli.ts; re-seed in the test's `afterAll` so later files keep their data

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T043 Merge contracts/openapi.yaml into ../shared/contracts/openapi.yaml (paths, schemas, parameters; `info.version` 0.3.0 → 0.4.0) and add field code `INVALID_COMBINATION` plus the `attr[...]` query convention and `/media` static path to ../shared/contracts/api-conventions.md (§6, §7)
- [X] T044 Compare `/api/docs-json` with ../shared/contracts/openapi.yaml for the 12 catalog endpoints and fix decorators/DTOs until they match (constitution I)
- [X] T045 [P] Write scripts/bench-catalog.mjs: create a scratch database, migrate, insert 50,000 synthetic published listings across categories/cities, run 200 representative searches (filters, keyword, distance, facets) and detail requests against a started API, print p50/p95; record results in research.md R14 (SC-002). A p95 above 300 ms fails this task: fix (index/query change) and re-measure before completion
- [X] T046 [P] Update README.md (demo data commands, `/media`, catalog endpoints, image rights note) and AGENTS.md (catalog modules, visibility rule, search builder location)
- [X] T047 Run quality gates and fix failures: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build`, `npm run format`
- [X] T048 Run quickstart.md scenarios 1–14 against a running API with demo data and write the stage report (work done, files, dependencies, tests, remaining items, limitations)

---

## Dependencies & Execution Order

- **Setup (1)** → **Foundational (2)** → stories. T010 depends on T007–T009; T015–T017 depend on T011 (categories must exist for attribute validation).
- **US1 (3)** first: its card mapper (T030) and attribute validation (T027) are reused by US2–US4.
- **US2 (4)**, **US3 (5)**, **US4 (6)** depend on US1's T030; they are otherwise independent and can run in parallel (different files, except listings.controller.ts/listings.service.ts shared by US2 and US3 — run T035 before T037).
- **US5 (7)** depends only on Foundational (T016).
- **Polish (8)** after all stories.

### Parallel Opportunities

- Setup: T002, T003, T006 together; T004 then T005.
- Foundational: T007, T008, T009 together; T015 alongside T010–T014.
- US1 tests T018–T023 together; T024, T025, T026 together.
- After US1: US4 (T039–T040) and US5 (T041–T042) alongside US2/US3.

## Parallel Example: User Story 1

```bash
Task: "Keyword query tests in src/modules/listings/search/keyword-query.spec.ts"
Task: "Attribute filter tests in src/modules/listings/search/attribute-filters.spec.ts"
Task: "Search DTO tests in src/modules/listings/search/search-listings.query.dto.spec.ts"
Task: "Categories e2e in test/catalog/categories.e2e-spec.ts"
Task: "Search e2e in test/catalog/search.e2e-spec.ts"
```

## Implementation Strategy

1. Setup + Foundational → demo data visible in the database.
2. **MVP = US1**: categories + search → the frontend browse page can be built.
3. US2 → listing detail page; US3 → landing page sections; US4 → provider pages.
4. US5 hardening, then polish (contract merge, benchmark, docs).

The frontend landing/public-pages feature can start once US1–US3 are done.

## Notes

- Constrained fields cite data-model.md `table.column`; tasks do not restate the constraints.
- SC-007 (frontend renders the pages from this data alone) is verified by the frontend landing/public-pages feature, not here.
- Prerequisite outside the code: the `rentivo` / `rentivo_test` databases (feature 001 quickstart).
- Commit only when the project owner asks.
