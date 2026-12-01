# Rentivo API

The REST API of **Rentivo** ("Rent More. Own Less."), a multi-vendor rental marketplace. It serves
the web app (`../rentivo-frontend`) and a future mobile app with the same endpoints.

- Stack: NestJS 12 (ESM), TypeScript (strict), PostgreSQL 17, TypeORM 1.1, class-validator, Vitest
- API: `http://localhost:4000/api/v1` · Docs: `http://localhost:4000/api/docs`
- Rules: [constitution](.specify/memory/constitution.md) · shared contract:
  [`../shared/contracts/`](../shared/contracts/) · product spec: [`../sdd/master-spec.md`](../sdd/master-spec.md)
- Feature specs (Spec Kit): [`specs/`](specs/)

## Prerequisites

- Node.js **24.11 or newer** (TypeORM 1.1 requirement)
- PostgreSQL 17 listening on **port 3000** (set `port = 3000` in `postgresql.conf` and restart
  the service)

## First-time setup

1. Create the database login and databases (once, as the `postgres` superuser):

   ```sql
   CREATE ROLE rentivo LOGIN PASSWORD '<choose-one>';
   CREATE DATABASE rentivo OWNER rentivo;
   CREATE DATABASE rentivo_test OWNER rentivo;  -- used and reset by the e2e tests
   ```

   A dedicated `rentivo` login is recommended over `postgres`; it needs no superuser rights
   (the extensions the migrations create, `pgcrypto` and `btree_gist`, are trusted in PG 13+).

2. Configure and install:

   ```bash
   npm install
   cp .env.example .env              # set DATABASE_PASSWORD (and real JWT secrets in production)
   cp .env.test.example .env.test    # set the same password; points at rentivo_test
   npm run migration:run             # builds, then applies pending migrations
   npm run start:dev                 # http://localhost:4000
   ```

3. Check: `curl http://localhost:4000/api/v1/health/ready` → `{"status":"ok","checks":{"database":"up"}}`

Every setting is validated at startup; a missing or malformed value stops the app with a message
naming the key (never its value). All keys and defaults: [`.env.example`](.env.example).

## Scripts

| Command | Does |
| --- | --- |
| `npm run start:dev` | Watch mode with `.env` |
| `npm run build` / `npm run start:prod` | Compile to `dist/`, run the compiled app |
| `npm run migration:run` | Build, apply pending migrations |
| `npm run demo:seed` | Build, load the demo catalog (idempotent; refused in production) |
| `npm run demo:reset` | Remove demo providers and listings only |
| `npm run migration:revert` | Build, undo the most recent migration |
| `npm run migration:show` | List migrations and whether they are applied |
| `npm run migration:generate -- AddListings` | Generate a migration from entity changes into `src/database/migrations/` |
| `npm run migration:create -- AddListings` | Create an empty migration |
| `npm test` | Unit tests (`src/**/*.spec.ts`) |
| `npm run test:e2e` | Build + migrate `rentivo_test`, then e2e tests (`test/*.e2e-spec.ts`) |
| `npm run lint` · `npm run typecheck` · `npm run format` | oxlint · `tsc --noEmit` · Prettier |

Migration scripts read `.env`; set `ENV_FILE=<path>` to use another file. The e2e suite reads
`.env.test`; set `E2E_ENV_FILE=<path>` to use another file.

The schema is changed **only** through migrations: TypeORM `synchronize` is off in every
environment, and migrations are a release step, not run at startup. Read generated SQL before
committing it.

## Marketplace catalog (feature 002)

Public, no-login endpoints used by the landing, browse and listing pages (web and mobile). Full
contract: [`../shared/contracts/openapi.yaml`](../shared/contracts/openapi.yaml).

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/categories` · `/categories/{idOrSlug}` | 16 data-driven categories, subcategories, filter attributes, counts |
| `GET /api/v1/listings` | Search: `q`, `category`, `subcategory`, `city`, `lat`/`lng`/`radiusKm`, `unit`, `minPrice`/`maxPrice`, `attr[key]=…`, `minRating`, `verifiedOnly`, `availableNow`, `sort`, paging — plus facets |
| `GET /api/v1/listings/{idOrSlug}` · `/similar` | Listing detail and similar listings |
| `GET /api/v1/listings/featured` · `/recommended` · `/recent` | Landing page sections |
| `GET /api/v1/locations` | Popular cities |
| `GET /api/v1/providers` · `/providers/{idOrSlug}` · `/listings` | Public provider profiles |
| `GET /media/{path}` | Images (absolute URLs in responses, cross-origin, cached) |

Demo data: `npm run demo:seed` loads 15 providers and 68 listings (65 public) across all 16
categories and 6 cities. The 13 car photos come from `rentivo-frontend/public/car/` and look like
manufacturer press images — **confirm usage rights before any public deployment**; other categories
use flat illustrations until real photos exist. Set `PUBLIC_BASE_URL` to the API's public origin.

Performance: `ENV_FILE=<env of a *_bench database> node scripts/bench-catalog.mjs` fills 50,000
synthetic listings and checks p95 < 300 ms (last run: 129 ms, see
`specs/002-marketplace-catalog/research.md` R14).

## Layout

```text
src/
├── main.ts            bootstrap (validates config first, readable startup errors)
├── app.setup.ts       configureApp(): all HTTP behaviour, shared by main.ts and e2e tests
├── app.module.ts      Observe, config, database, rate limit, health; global error filter
├── config/            validated environment (EnvironmentVariables) and typed AppConfig
├── database/          TypeORM options, CLI data source, naming strategy, base entities, migrations/
├── common/            errors (Problem Details), validation, middleware, logging, money,
│                      pagination, swagger helpers, rate limiting, @Public()
└── modules/<domain>/  one Nest module per domain: health, categories, providers, listings
                       (search in listings/search/), demo-data (CLI only, not in the API)
storage/public/        files served at /media (demo photos and illustrations under demo/)
test/                  e2e tests and their setup (real PostgreSQL)
scripts/migration.mjs  cross-platform wrapper for the TypeORM migration CLI
```

## Conventions for new features

- Every endpoint lives under `/api/v1`; errors are RFC 9457 Problem Details with a stable `code`
  (throw `AppException(status, 'SOME_CODE', detail)`); invalid input is a 422 with `errors[]`.
- DTOs use class-validator. Optional fields use `@ValidateIf((_, v) => v !== undefined)`, not
  `@IsOptional()`, so `null` is still validated. Query numbers need `@Type(() => Number)`.
- Lists extend `PaginationQueryDto` and return `buildPage(...)`; sort fields are whitelisted
  with `parseSort()`.
- Money is `Money` (exact, bigint centavos) in code, `@MoneyColumn()` (`numeric(14,2)`) in the
  database, and `{ amount: "1250.00", currency: "PHP" }` in the API. Never use floats.
- Entities extend `AppBaseEntity` or `SoftDeletableEntity` and declare their plural table name.
- Public visibility of listings is one rule: `applyPublicVisibility()` in
  `src/modules/listings/listing-visibility.ts` (published, not deleted, active category and provider).
  Every public query uses it.
- Mark routes that need no login with `@Public()`; everything else will require a token once
  authentication (feature 002) lands.

## Observability (NestJS Observe)

The app is instrumented for [NestJS Observe](https://observe.nestjs.com); reporting is enabled
only in production and only once linked. To link it, run `npx @nestjs/observe link` and approve
the code it prints at observe.nestjs.com/link; it writes `OBSERVE_APP_KEY` and
`OBSERVE_APP_SECRET` into `.env`. In production, set both in the environment instead.
