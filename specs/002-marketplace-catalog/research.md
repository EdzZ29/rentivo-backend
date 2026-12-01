# Research: Marketplace Catalog (002)

Builds on feature 001 (TypeORM 1.1, PostgreSQL 17, class-validator, Problem Details, `Money`,
pagination, `@Public()`). Verified against the installed stack on 2026-11-27. No
`NEEDS CLARIFICATION` items remain.

## R1. Module boundaries

- **Decision**: three Nest modules — `categories` (categories, attribute definitions),
  `providers` (public provider profiles), `listings` (listings, images, search, discovery,
  similar). `listings` imports the exported read services of the other two. A `demo-data` module
  (not imported by `AppModule`) holds the seed command.
- **Rationale**: constitution II module list (`categories`, `listings`); provider profiles are a
  separate bounded concept that the auth and business features will attach to.

## R2. Prices: columns, not a price table

- **Decision**: four nullable `NUMERIC(14,2)` columns on `listings` — `price_hour`, `price_day`,
  `price_week`, `price_month` — with a CHECK that at least one is set, plus `currency char(3)
  default 'PHP'`. The "any" unit is `COALESCE(price_day, price_hour, price_week, price_month)` with
  the matching unit via `CASE`.
- **Rationale**: the four units are fixed (master spec §8), filtering and sorting by one unit
  needs no join, and partial indexes per unit keep price search fast. Custom/seasonal pricing (a
  later feature) gets its own table then.
- **Alternatives**: `listing_prices(listing_id, unit, amount)` — normalized but every search
  needs a join plus a pivot for "any"; rejected for this fixed set.

## R3. Attribute values: JSONB validated against definitions

- **Decision**: `listings.attributes jsonb NOT NULL default '{}'` keyed by attribute key
  (`{"bodyType":"sedan","seats":5,"features":["dashcam"]}`), GIN index (`jsonb_path_ops`).
  Values are validated in the service against `category_attributes` (type, options, unit). Filters
  translate to containment/comparison: single/multi-select `attributes->>'k' = ANY(:values)` or
  `attributes->'k' ?| :values` (arrays); number `(attributes->>'k')::numeric BETWEEN`; boolean
  `attributes @> '{"k":true}'`.
- **Rationale**: attributes are defined by admins at runtime (master spec §5); an EAV table makes
  every filter a self-join. JSONB + GIN is the standard PostgreSQL answer.
- **Alternatives**: EAV `listing_attribute_values` — rejected (query complexity, N joins).
  Recorded in Complexity Tracking as a deliberate denormalization.

## R4. Keyword search

- **Decision**: PostgreSQL full-text search with the `simple` configuration (no English stemming;
  listings mix English and Filipino) plus `unaccent`-free normalization:
  - `listings.search_vector tsvector GENERATED ALWAYS AS (setweight(to_tsvector('simple',
    coalesce(title,'')),'A') || setweight(to_tsvector('simple', coalesce(area,'') || ' ' ||
    coalesce(city,'')),'B') || setweight(to_tsvector('simple', coalesce(description,'')),'C'))
    STORED`, GIN index;
  - `provider_profiles.search_vector` (display name, weight A), GIN index.
  - The query is built from the user's words, each sanitized to `[\p{L}\p{N}]+`, joined with `&`
    and given prefix matching (`honda:* & city:*`), passed as a bound parameter to `to_tsquery`.
  - Relevance = `ts_rank(listing.search_vector, q) + 0.3 * ts_rank(provider.search_vector, q)`.
- **Rationale**: spec FR-010 / assumption (title, description, city, area, provider name; title
  ranks higher). Prefix matching makes partial words work ("hon" → Honda). No extension needed.
- **Alternatives**: `pg_trgm` similarity — better for typos but slower ranking; can be added later.

## R5. Distance and radius without PostGIS

- **Decision**: exact `latitude`/`longitude` `NUMERIC(9,6)` on listings; a bounding-box prefilter
  (`latitude BETWEEN :minLat AND :maxLat AND longitude BETWEEN :minLng AND :maxLng`, B-tree index on
  `(latitude, longitude)`), then the haversine distance computed in SQL for the exact radius and
  for sorting. Public responses return coordinates rounded to 3 decimals (~110 m) and distance in
  meters rounded to 10 m.
- **Rationale**: PostGIS is not installed and `earthdistance` is not a trusted extension (needs a
  superuser); haversine + bounding box is fast at the target scale (SC-002) and needs no extension.
- **Alternatives**: PostGIS — best long-term for maps; adopt when geo features grow (documented).

## R6. Facets

- **Decision**: one search request runs three parameterized queries sharing one filter builder:
  (1) the page (`ORDER BY … LIMIT/OFFSET`) and `count(*)` (separate query), (2) counts per
  category with every filter except category, (3) the price histogram for the selected unit with
  every filter except price: `min`/`max` then `width_bucket(price, min, max + step, 24)` grouped.
  Buckets are returned as `{ from, to, count }` in whole pesos.
- **Rationale**: FR-014 needs facets that ignore their own filter; three indexed queries stay
  within SC-002 and avoid caching complexity.

## R7. Query building safety

- **Decision**: a `ListingSearchQueryBuilder` that appends conditions to a TypeORM
  `SelectQueryBuilder` with **named parameters only**; attribute keys are taken from the category's
  definitions (never from raw input) and embedded through a bound parameter
  (`attributes->>:attrKey`); sort keys map through a fixed whitelist. No user string is ever
  concatenated into SQL.
- **Rationale**: constitution IV (safe TypeORM usage, SQL-injection protection).

## R8. Query string format

- **Decision**: Express "extended" query parser (`app.set('query parser', 'extended')` in
  `configureApp`) so `attr[bodyType]=sedan,suv&attr[seats]=5..7&attr[aircon]=true` arrives as
  `{ attr: { bodyType: 'sedan,suv', seats: '5..7', aircon: 'true' } }`. `SearchListingsQueryDto`
  declares fixed params; `attr` is validated as an object of ≤ 20 string values (≤ 200 chars) and
  then against the category's filterable attributes (unknown key → 422 `UNKNOWN_FIELD` on
  `attr.<key>`; attribute filters require `category`). Ranges use `min..max` (either side
  optional).
- Sort values (contract §7 style): `relevance`, `distance`, `price`, `-price`, `-rating`,
  `-publishedAt` (default as in FR-011).
- **Rationale**: readable, shareable URLs for the frontend (master spec §8), works for mobile.

## R9. Slugs and reserved paths

- **Decision**: listings, categories and providers have unique `slug varchar(140)`; generated as
  `kebab(title)-<6 base36 chars>` for listings, `kebab(name)` for categories/providers. Detail
  routes accept a UUID or a slug (`/listings/:idOrSlug`). Static sub-routes (`featured`,
  `recommended`, `recent`) are declared before the parameter route and are reserved words that
  slugs can never take (CHECK constraint).

## R10. Public visibility in one place

- **Decision**: `ListingVisibility.applyPublic(qb)` adds `listing.status = 'PUBLISHED' AND
  category.is_active AND provider.status = 'ACTIVE'` (and `listing.deleted_at IS NULL`); every
  public query uses it. A partial index `WHERE status = 'PUBLISHED' AND deleted_at IS NULL`
  supports it. Tests assert hidden rows never leak (SC-003).

## R11. Images and static files

- **Decision**: `listing_images(listing_id, path, alt_text, position, width, height)`. Files live
  under the API's `storage/public/` folder (demo files under `storage/public/demo/`), served
  read-only at **`/media/*`** with `app.useStaticAssets()` (Express, no new dependency):
  `Cache-Control: public, max-age=86400, immutable` for demo files, `X-Content-Type-Options`,
  and `Cross-Origin-Resource-Policy: cross-origin` (helmet's default `same-origin` would block
  `<img>` on the web app at another origin). The outside-API 404 middleware lets `/media/` through.
  Responses return absolute URLs built from a new `PUBLIC_BASE_URL` setting (default
  `http://localhost:4000`) so web and mobile use them as-is. Missing alt text falls back to the
  listing title.
- **Demo photos**: per the project owner, the car photos in `rentivo-frontend/public/car/` are the
  Cars & Vehicles demo images: 13 distinct files are copied to
  `storage/public/demo/cars/<clean-name>.webp` (the four `toyota-vios-*` files are byte-identical
  — one copy, `toyota-vios.webp`, used for the Vios listings). Other categories use flat
  illustration SVGs (`storage/public/demo/illustrations/*.svg`, solid colors, no gradients) until
  real photos are provided; the seed manifest maps each demo listing to its file, so swapping in
  photos is a data change only.
- **Rights**: the car photos look like manufacturer press images; usable for local/staging demo,
  confirm rights before public deployment (noted in quickstart).
- **Alternatives**: serve demo images from the frontend `public/` — rejected (mobile app and API
  independence, constitution I).

## R12. Demo data load

- **Decision**: `npm run demo:seed` / `npm run demo:reset` run a standalone Nest application
  context (`NestFactory.createApplicationContext(DemoDataModule)`) from `dist/` (same wrapper style
  as migrations). Records carry `is_demo boolean NOT NULL DEFAULT false`. IDs are deterministic
  (UUID v5 from the demo slug, namespace constant) and rows are upserted
  (`INSERT … ON CONFLICT (id) DO UPDATE`), so re-running is idempotent. Reset deletes
  `WHERE is_demo` in one transaction (images cascade). Refuses when `NODE_ENV=production` unless
  `--force-production` is passed. Data lives in a typed manifest (`demo-data/manifest/*.ts`):
  ≥ 60 listings over ≥ 12 categories in Cebu City, Mandaue, Lapu-Lapu, Makati, Quezon City and
  Davao City; ≥ 12 providers.
- **Rationale**: FR-020–FR-022; deterministic IDs make links stable across reloads (useful for
  frontend development).

## R13. Initial categories as a migration

- **Decision**: categories, subcategories and attribute definitions for the 16 master-spec
  categories are inserted by a data migration (`SeedCategories`) with fixed UUIDs and slugs, so
  they exist in every environment (FR-003). `down()` deletes only those fixed IDs.
- **Rationale**: platform data, not demo data; admins will edit them later through the admin
  feature.

## R14. Read performance

- **Decision**: indexes listed in data-model; `Cache-Control: public, max-age=60` on categories and
  discovery endpoints, `max-age=30` on search and detail (safe: public, non-personalized); no Redis.
  A benchmark script (`scripts/bench-catalog.mjs`) fills a scratch database with 50,000 synthetic
  listings and reports p95 for representative searches (SC-002).
- **Rationale**: constitution VII — measure, add caching infrastructure only if needed.
- **Measured 2026-11-27 (T045)**, PostgreSQL 17 local, 50,000 published listings, 200 requests
  after warm-up (`scripts/bench-catalog.mjs`):

  | Request | p50 ms | p95 ms |
  | --- | --- | --- |
  | browse (page n) | 102.3 | 112.4 |
  | category + day price + attribute | 67.3 | 87.9 |
  | keyword | 75.5 | 83.8 |
  | near + distance sort | 121.5 | 153.4 |
  | verified + rating sort | 67.1 | 136.2 |
  | detail by slug | 4.4 | 6.1 |
  | **all** | **73.4** | **129.2** |

  PASS (budget 300 ms). Each search runs four queries (page, count, category facet, histogram);
  distance search is the slowest and the first candidate for PostGIS or caching if traffic grows.

## R15. Similar and recommended

- **Similar**: same category, `ORDER BY (subcategory_id = :sub) DESC, abs(coalesce(price_day,
  0) - :priceDay) ASC, rating_avg DESC, id` limit 8, excluding the listing.
- **Recommended**: available-now published listings ordered by a Bayesian score
  `(review_count * rating_avg + 10 * 4.0) / (review_count + 10)` desc — avoids 5.0 ratings with one
  review dominating.

## R16. Provider profile fields and privacy

- **Decision**: `provider_profiles` has no contact fields at all in this feature; `user_id` /
  `business_id` columns are added by later features. Public response DTOs whitelist fields
  explicitly (constitution V).

## Packages

No new dependencies. Uses existing NestJS, TypeORM, class-validator. (Express's extended query
parser and static serving are built in.)
