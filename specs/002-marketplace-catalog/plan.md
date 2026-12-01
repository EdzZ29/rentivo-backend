# Implementation Plan: Marketplace Catalog

**Branch**: `002-marketplace-catalog` | **Date**: 2026-11-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-marketplace-catalog/spec.md`

## Summary

Public, read-only catalog for the landing, browse and listing-detail pages (web and mobile):
data-driven categories with attribute definitions (16 initial categories via migration), public
provider profiles, listings (prices per unit, JSONB attributes, images, fees, policies, location),
PostgreSQL full-text + haversine search with facets (category counts, price histogram), detail,
similar, featured/recommended/recent, popular locations and verified providers. Images are served
by the API at `/media`; the owner's 13 car photos are the Cars & Vehicles demo images. An
idempotent, production-guarded demo seed fills ≥ 60 listings. No new dependencies. Decisions:
[research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node.js 26, ESM (as feature 001)

**Primary Dependencies**: NestJS 12, TypeORM 1.1 + pg, class-validator/transformer, @nestjs/swagger
— no additions

**Storage**: PostgreSQL 17 (port 3000): new tables `categories`, `category_attributes`,
`provider_profiles`, `listings`, `listing_fees`, `listing_images`, `listing_policies`; static files
under `storage/public/` served at `/media`

**Testing**: Vitest unit (query builder, filter parsing, card mapping, slugging, histogram), e2e on
real PostgreSQL (visibility, filters vs reference calculation, pagination stability, facets, detail,
discovery, seed idempotency, static media headers); benchmark script for SC-002

**Target Platform**: same as 001

**Project Type**: web-service

**Performance Goals**: p95 < 300 ms for search (with facets) and detail at 50,000 published listings
(SC-002)

**Constraints**: public endpoints only; never expose exact coordinates, contact data or hidden
listings; exact money; parameterized SQL only

**Scale/Scope**: 7 tables, 2 migrations, 12 endpoints, 1 seed command, ~60 demo listings

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Pre | Post-design |
| --- | --- | --- | --- |
| I. Contract-first, client-independent | Endpoints defined before code; merged into shared contract; usable by mobile | PASS | PASS — [contracts/openapi.yaml](contracts/openapi.yaml) (12 endpoints, facets, `/media`); absolute image URLs from `PUBLIC_BASE_URL`; merge 0.3.0 → 0.4.0 is a task |
| II. Modular architecture | Module boundaries stated | PASS | PASS — `categories`, `providers`, `listings` (+ standalone `demo-data` context) |
| III. Data integrity / TypeORM | Entities, migrations, indexes, DB invariants listed | PASS | PASS — data-model: FKs, CHECKs (≥ 1 price, ranges, reserved slugs), unique slugs/positions, partial + GIN indexes; migrations `CreateCatalog`, `SeedCategories` |
| IV. Security / authz | Access per endpoint; no client trust; injection-safe | PASS | PASS — all `@Public()` GET; visibility rule in one place (R10); parameterized query builder (R7); privacy of coordinates/contacts (R5, R16) |
| V. Validation & errors | DTOs + error codes listed | PASS | PASS — `SearchListingsQueryDto` + attribute validation against definitions; new field code `INVALID_COMBINATION` |
| VI. Tests | Mandatory areas planned | PASS | PASS — visibility leaks, filter correctness vs reference, pagination stability, money exactness |
| VII. Observability / performance / simplicity | Measured performance; no speculative infra | PASS | PASS — benchmark script; HTTP cache headers, no Redis |
| VIII. Financial correctness | Money exact | PASS | PASS — NUMERIC prices, `Money` in responses; whole-peso filters compared in SQL on NUMERIC |

## Project Structure

### Documentation (this feature)

```text
specs/002-marketplace-catalog/
├── plan.md · research.md · data-model.md · quickstart.md
├── contracts/openapi.yaml
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (`rentivo-backend/`)

```text
src/
├── app.setup.ts                       # + extended query parser, /media static (CORP cross-origin)
├── config/environment.ts              # + PUBLIC_BASE_URL, MEDIA_ROOT
├── common/
│   ├── middleware/outside-api-not-found.middleware.ts   # allow /media/
│   ├── http/cache-control.decorator.ts                  # @CacheControl('public, max-age=60')
│   └── media/media-url.ts                               # absolute URL builder
├── database/migrations/
│   ├── <ts>-CreateCatalog.ts
│   └── <ts>-SeedCategories.ts
└── modules/
    ├── categories/
    │   ├── entities/category.entity.ts, category-attribute.entity.ts
    │   ├── categories.service.ts      # read, attribute definitions incl. inherited
    │   ├── categories.controller.ts   # GET /categories, /categories/:idOrSlug
    │   ├── dto/…                      # response DTOs
    │   └── categories.module.ts
    ├── providers/
    │   ├── entities/provider-profile.entity.ts
    │   ├── providers.service.ts / providers.controller.ts / dto/… / providers.module.ts
    ├── listings/
    │   ├── entities/listing.entity.ts, listing-image.entity.ts, listing-fee.entity.ts, listing-policy.entity.ts
    │   ├── search/
    │   │   ├── search-listings.query.dto.ts
    │   │   ├── attribute-filters.ts         # parse/validate attr[...] against definitions
    │   │   ├── keyword-query.ts             # sanitize → prefix tsquery
    │   │   ├── listing-search.builder.ts    # filters, visibility, sort, distance (parameterized)
    │   │   └── facets.ts                    # category counts, histogram
    │   ├── listing-visibility.ts
    │   ├── listing-card.mapper.ts / listing-detail.mapper.ts
    │   ├── listings.service.ts              # search, detail, similar, featured, recommended, recent
    │   ├── listings.controller.ts           # /listings…
    │   ├── locations.controller.ts          # /locations
    │   └── listings.module.ts
    └── demo-data/                           # not imported by AppModule
        ├── manifest/providers.ts, listings.ts, images.ts
        ├── demo-data.service.ts             # seed (upsert, deterministic ids) / reset
        ├── demo-data.module.ts
        └── demo-data.cli.ts                 # entry: seed | reset [--force-production]
storage/public/demo/
├── cars/*.webp                      # 13 owner photos (copied from rentivo-frontend/public/car)
└── illustrations/*.svg              # other categories (flat, no gradients)
scripts/bench-catalog.mjs            # SC-002 benchmark on a scratch database
test/catalog/*.e2e-spec.ts            # visibility, search, facets, detail, discovery, providers, seed, media
```

**Structure Decision**: three domain modules per constitution II; search logic isolated in
`listings/search/` so it can be unit-tested without HTTP; demo data is a separate application
context so it never ships in the request path.

## Delivery Order (input for `/speckit-tasks`)

1. Config (`PUBLIC_BASE_URL`), `/media` static + headers, extended query parser, migrations
   `CreateCatalog` + `SeedCategories`, entities
2. Demo data (manifest, images copied, seed/reset CLI) — needed by every later e2e test
3. US1 search (DTO, attribute filters, keyword, builder, facets, mappers, endpoint)
4. US2 detail + similar
5. US3 discovery (featured, recommended, recent, locations, popular categories)
6. US4 providers
7. Contract merge, docs, benchmark, quality gates

## Complexity Tracking

| Item | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| JSONB `attributes` instead of a normalized EAV table | Admin-defined attributes per category; filters must stay single-table | EAV needs one self-join per filter and complicates facets |
| Price columns per unit instead of a price table | Four fixed units; filter/sort on one unit without joins | A price table needs a pivot for "any" on every search |
| Haversine in SQL instead of PostGIS | No superuser extension needed; meets SC-002 | PostGIS install/ops cost not justified yet; revisit with map features |
