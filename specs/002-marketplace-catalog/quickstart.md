# Quickstart & Validation: Marketplace Catalog (002)

Prerequisites: feature 001 set up ([../001-platform-foundation/quickstart.md](../001-platform-foundation/quickstart.md)),
`.env` with `PUBLIC_BASE_URL=http://localhost:4000`. Contracts: [contracts/openapi.yaml](contracts/openapi.yaml);
fields: [data-model.md](data-model.md).

## Setup

```bash
cd rentivo-backend
npm run migration:run      # CreateCatalog + SeedCategories (16 categories in every environment)
npm run demo:seed          # demo providers, listings, images (refuses in production)
npm run start:dev
```

Demo photos: the 13 car images are copied from `rentivo-frontend/public/car/` into
`storage/public/demo/cars/`. They appear to be manufacturer press photos — fine for local/staging
demos; confirm usage rights before any public deployment.

## Validation scenarios

| # | Story | Action | Expected |
| --- | --- | --- | --- |
| 1 | US1 | `GET /api/v1/categories` | 16 categories in order; Cars and Vehicles has subcategories and filterable attributes (transmission, fuel, seats…) |
| 2 | US1 | `GET /api/v1/listings` | `data` (20), `meta.totalItems` ≥ 60, `facets.categories`, `facets.price.buckets` |
| 3 | US1 | `GET /api/v1/listings?category=cars-and-vehicles&unit=day&minPrice=1500&maxPrice=3000&attr[transmission]=automatic` | only automatic cars priced ₱1,500–₱3,000/day, price unit DAY on every card |
| 4 | US1 | `GET /api/v1/listings?lat=10.3157&lng=123.8854&radiusKm=5&sort=distance` | Cebu City listings, nearest first, `distanceMeters` ascending |
| 5 | US1 | `GET /api/v1/listings?q=vios` | Vios listings first (title match) |
| 6 | US1 | `GET /api/v1/listings?attr[transmission]=automatic` (no category) | 422 `VALIDATION_ERROR`, field `attr`, code `INVALID_COMBINATION` |
| 7 | US1 | `GET /api/v1/listings?minPrice=500&maxPrice=100` | 422 on `maxPrice` |
| 8 | US2 | `GET /api/v1/listings/<slug of a demo Vios>` | full detail; image URL `http://localhost:4000/media/demo/cars/toyota-vios.webp` loads (200, `image/webp`) |
| 9 | US2 | open the URL of an image from the web app origin | loads (Cross-Origin-Resource-Policy: cross-origin) |
| 10 | US2 | `GET /api/v1/listings/<archived demo slug>` | 404 `NOT_FOUND` |
| 11 | US3 | `/listings/featured`, `/listings/recommended`, `/listings/recent`, `/locations`, `/categories?sort=popular` | non-empty, ordered as specified |
| 12 | US4 | `GET /api/v1/providers/<demo provider slug>` and `/listings` | profile + its published listings; suspended demo provider → 404 |
| 13 | US5 | `npm run demo:seed` twice; `npm run demo:reset` | same counts after the 2nd run; reset leaves categories, removes all demo listings/providers |
| 14 | US5 | `NODE_ENV=production npm run demo:seed` | refuses, exit code ≠ 0, nothing written |

## Automated checks

```bash
npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build
node scripts/bench-catalog.mjs   # 50,000 synthetic listings in a scratch DB; prints p95 (SC-002 < 300 ms)
```
