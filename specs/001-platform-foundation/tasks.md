---

description: "Task list for 001-platform-foundation"
---

# Tasks: Platform Foundation

**Input**: Design documents from `specs/001-platform-foundation/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/openapi.yaml](contracts/openapi.yaml),
[quickstart.md](quickstart.md)

**Tests**: Required. The spec's success criteria SC-002, SC-003, SC-004, SC-007, SC-008 and
SC-009 are verified by automated tests, and constitution VI mandates real-PostgreSQL tests.
Within each story, write the tests first and confirm they fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested
on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: User story from spec.md (US1–US4)
- Paths are relative to `rentivo-backend/` unless they start with `../`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, scripts, lint rules, and removal of the sample code

- [X] T001 Install runtime dependencies `@nestjs/config@^12.1.1 @nestjs/typeorm@^12.0.3 typeorm@^1.1.3 pg@^8.23.1 @nestjs/swagger@^12.1.3 @nestjs/terminus@^12.2.0 @nestjs/throttler@^6.8.0 class-validator@^0.15.1 class-transformer@^0.5.1 helmet@^8.3.0` and dev dependency `@types/pg@^8.23.1` (research R22); record exact resolved versions in package.json
- [X] T002 Create the cross-platform wrapper scripts/migration.mjs (`node scripts/migration.mjs <generate|create|run|revert|show> [Name]`: runs `npm run build` when needed, then spawns `node --env-file=.env node_modules/typeorm/cli.js migration:<cmd> -d <compiled data-source.js>` with `src/database/migrations/<Name>` for generate/create; fails with usage text when Name is missing) and add npm scripts `migration:generate`, `migration:create`, `migration:run`, `migration:revert`, `migration:show` to package.json that call it, so names are passed as `npm run migration:create -- InitPlatform` on Windows and Unix alike (research R4); fix `start:prod` to the real compiled path of `main.js` (check `tsconfig.build.json` rootDir/outDir)
- [X] T003 [P] Set `typescript/no-explicit-any` to `"error"` in .oxlintrc.json (research R21)
- [X] T004 [P] Enable the `@nestjs/swagger` CLI plugin with `introspectComments` and `classValidatorShim` in nest-cli.json (research R16); confirm `nest build` still succeeds with the ESM output
- [X] T005 [P] Delete the sample `src/app.controller.ts`, `src/app.service.ts`, `src/app.controller.spec.ts`, `test/app.e2e-spec.ts` and remove their references from src/app.module.ts (FR-011)
- [X] T006 [P] Move `createObserveModule()` from src/app.module.ts into src/observe.ts, set `enabled` to production-only and ignore `/api/v1/health/*` (research R15, `nestjs-production` skill); update imports in src/main.ts and src/app.module.ts

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Validated configuration, logger, the shared `configureApp()` bootstrap, and the e2e
harness. Every story depends on these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T007 Write unit tests for configuration validation in src/config/environment.spec.ts: each required key missing produces an error naming the key; malformed values (non-numeric port, bad URL, `*` in CORS list, bad duration) fail; defaults apply; error text never contains secret values; production rejects `change_me`, secrets under 32 chars, and identical JWT secrets (FR-002, FR-003, SC-002)
- [X] T008 Implement `EnvironmentVariables` and `validate()` in src/config/environment.ts with class-validator + class-transformer, covering every key, type, default and rule in data-model.md §1 (`EnvironmentVariables.NODE_ENV` … `EnvironmentVariables.SHUTDOWN_GRACE_MS`); errors list key names only (research R6)
- [X] T009 Implement the typed `AppConfig` provider in src/config/app-config.ts (grouped getters: `app`, `database`, `cors`, `jwt`, `throttle`, `http`, `swagger`, `log`) and src/config/config.module.ts wrapping `ConfigModule.forRoot({ isGlobal: true, cache: true, validate })` and exporting `AppConfig` (depends on T008)
- [X] T010 [P] Implement the logger factory in src/common/logging/logger.factory.ts: `ConsoleLogger` with `json` per `LOG_FORMAT`, log levels per `LOG_LEVEL`, and the redact key list from research R11
- [X] T011 Create src/app.setup.ts exporting `configureApp(app, config)`; at this stage it sets `enableShutdownHooks()` and `disable('x-powered-by')`, and is the only place later tasks add HTTP behaviour. Rewrite src/main.ts to create the app with `rawBody: true`, the logger from T010 and `instrument: ObserveInstrument`, call `configureApp`, and listen on `AppConfig.app.port` (depends on T009, T010)
- [X] T012 Wire `ConfigModule` (from T009) into src/app.module.ts after `ObserveModule`
- [X] T013 [P] Create .env.example with every key from data-model.md §1, safe placeholder values and comments, and .env.test.example pointing at database `rentivo_test`; confirm .gitignore ignores `.env` and `.env.test` (add `.env.test` if missing) (FR-004)
- [X] T014 Create the e2e harness: test/setup/global-setup.ts (loads `.env.test` via `process.loadEnvFile`, builds once, runs pending migrations against `rentivo_test`), test/setup/create-test-app.ts (compiles `AppModule` plus optional extra controllers and providers, calls `configureApp`, `app.init()`), and update vitest.config.e2e.ts with `globalSetup` and `fileParallelism: false` (research R20)

**Checkpoint**: The app boots with validated configuration (no routes yet); the harness can start it in tests.

---

## Phase 3: User Story 1 — Configured API connected to the database (Priority: P1) 🎯 MVP

**Goal**: The API refuses bad configuration, connects to PostgreSQL on port 3000 with no auto-sync, and the schema changes only through migrations that can be applied and reverted.

**Independent Test**: Start with a valid `.env` and the server listens on 4000 and is connected; remove `DATABASE_PASSWORD` and startup fails naming it; `migration:run` / `migration:revert` / `migration:run` succeed (quickstart scenarios 1–4).

### Tests for User Story 1 ⚠️

- [X] T015 [P] [US1] Unit tests for `SnakeNamingStrategy` in src/database/snake-naming.strategy.spec.ts: column `createdAt` → `created_at`, relation `owner` → `owner_id`, join table, fallback table name for class `ListingImage` → `listing_image`, explicit table name kept unchanged
- [X] T016 [P] [US1] Unit test for `buildTypeOrmOptions()` in src/database/typeorm-options.spec.ts: `synchronize` is always `false` and `migrationsRun` is `false` regardless of environment, pool `max` and retry settings come from config, migrations glob points at compiled `.js` files (FR-005, FR-006)
- [X] T017 [P] [US1] Startup e2e tests in test/startup.e2e-spec.ts: spawn the compiled `main.js` with (a) `DATABASE_PASSWORD` missing, (b) `PORT=abc`, (c) `NODE_ENV=production` with `JWT_SECRET=change_me`, (d) a valid configuration whose `PORT` is already held by a `net.Server` the test opens; assert non-zero exit, stderr names the key (a–c) or says the port is in use (d), and stderr contains none of the provided secret values (SC-002, spec edge case "port already in use")
- [X] T018 [P] [US1] Migration e2e test in test/database.e2e-spec.ts: on `rentivo_test`, drop and recreate the `public` schema and drop the extensions to get an empty database; run **all** migrations from zero through the `DataSource` API; assert `InitPlatform` is recorded in the `migrations` table and `pgcrypto` and `btree_gist` exist; undo every migration, then run them all again without errors; leave the database fully migrated for the other e2e files (SC-004, constitution quality gate "migrations run cleanly on an empty database")

### Implementation for User Story 1

- [X] T019 [P] [US1] Implement `SnakeNamingStrategy extends DefaultNamingStrategy` in src/database/snake-naming.strategy.ts (research R3, data-model.md §2)
- [X] T020 [US1] Implement `buildTypeOrmOptions(config)` in src/database/typeorm-options.ts: postgres type, host/port/name/user/password/ssl, `synchronize: false` hard-coded, `migrationsRun: false`, `namingStrategy`, `extra: { max, connectionTimeoutMillis, idleTimeoutMillis }`, migrations path resolved with `import.meta.dirname` (research R2, R4; depends on T019)
- [X] T021 [US1] Implement src/database/database.module.ts with `TypeOrmModule.forRootAsync({ inject: [AppConfig], useFactory })` adding `autoLoadEntities: true`, `retryAttempts: DATABASE_CONNECT_RETRIES`, `retryDelay: DATABASE_CONNECT_RETRY_DELAY_MS`; import it in src/app.module.ts (depends on T020)
- [X] T022 [US1] Implement src/database/data-source.ts: validate `process.env` with `validate()` from T008, build options with `buildTypeOrmOptions`, export a default `DataSource` for the TypeORM CLI (depends on T020)
- [X] T023 [US1] Create the `InitPlatform` migration with `npm run migration:create -- InitPlatform` in src/database/migrations/; `up` runs `CREATE EXTENSION IF NOT EXISTS "pgcrypto"` and `btree_gist`; `down` drops both only if no other object depends on them (research R5, FR-008)
- [X] T024 [US1] Verify the migration workflow against the local `rentivo` database: `npm run migration:run`, `migration:show`, `migration:revert`, `migration:run`. Run two `migration:run` processes at once and confirm only one applies migrations (research R4). Record any CLI flag adjustments in research.md R4
- [X] T025 [US1] Make startup failures readable: in src/main.ts catch bootstrap errors, log the configuration error message or "database unreachable after N attempts" without connection secrets, and exit with code 1 (spec edge cases)

**Checkpoint**: US1 is functional — validated startup, database connection, migrations. Quickstart scenarios 1–4 pass.

---

## Phase 4: User Story 2 — Consistent, versioned, documented responses (Priority: P1)

**Goal**: Everything is served under `/api/v1`; every error is a Problem Details body with a stable code and trace id; validation gives 422 with field errors; docs at `/api/docs`.

**Independent Test**: An unknown route, invalid input, and an unknown field each return the standard problem shape with the right status and code; `/api/docs` lists the endpoints (quickstart scenarios 5–8, 13).

### Tests for User Story 2 ⚠️

- [X] T026 [P] [US2] Unit tests for the validation flattener in src/common/validation/validation-exception.factory.spec.ts: nested `address.city` path, array index paths (`items.0.name`), constraint → field code mapping (`REQUIRED`, `INVALID_TYPE`, `OUT_OF_RANGE`, `TOO_SHORT`, `TOO_LONG`, `INVALID_FORMAT`, `UNKNOWN_FIELD`, fallback `INVALID_VALUE`) per data-model.md §5 `FieldError.code`
- [X] T027 [P] [US2] Unit tests for problem mapping in src/common/errors/problem-details.spec.ts: each row of the research R9 table maps to the right `ProblemDetails.status`, `ProblemDetails.code`, `ProblemDetails.title` and `ProblemDetails.type` (data-model.md §5); a PostgreSQL connection error (`ECONNREFUSED`, SQLSTATE `08006`, `57P01`) maps to 503 `SERVICE_UNAVAILABLE` while a constraint error (`23505`) does not; 500s use a generic `detail`
- [X] T028 [P] [US2] Unit tests for the trace-id middleware in src/common/middleware/trace-id.middleware.spec.ts: a valid incoming `X-Request-Id` is reused; one too long or with unsafe characters is replaced by a UUID; the response header is always set
- [X] T029 [P] [US2] Errors e2e tests in test/errors.e2e-spec.ts, using a test-only controller in test/setup/test-probe.controller.ts with a nested-DTO `POST` route, a `GET` that throws a plain `Error`, and an `AppException` route. Assert: 404 for an unknown path and for `GET /api/v1`; 404 for unversioned `/api/...`; 400 `MALFORMED_REQUEST` for invalid JSON; 413 `PAYLOAD_TOO_LARGE` over 1 MB; 422 `VALIDATION_ERROR` with `errors[]` for invalid fields and for an unknown field; 500 `INTERNAL_ERROR` with no stack trace or message leak; custom `AppException` code passes through. Every case has `content-type: application/problem+json` and `traceId` equal to the `X-Request-Id` header (SC-003)
- [X] T030 [P] [US2] Docs e2e tests in test/docs.e2e-spec.ts: with `SWAGGER_ENABLED=true`, `/api/docs` returns HTML and `/api/docs-json` lists `/api/v1/health/live`, `/api/v1/health/ready` and the `bearer` security scheme; with it `false`, both return 404 (FR-012, FR-013)

### Implementation for User Story 2

- [X] T031 [P] [US2] Implement Problem Details types and the status→code/title map in src/common/errors/problem-details.ts (data-model.md §5 `ProblemDetails.*`, `FieldError.*`), plus `AppException(status, code, detail?)` in src/common/errors/app.exception.ts and `ValidationProblemException` in src/common/errors/validation-problem.exception.ts
- [X] T032 [US2] Implement the global `ProblemDetailsFilter` (`@Catch()`) in src/common/errors/problem-details.filter.ts following the research R9 mapping: body-parser `entity.parse.failed` and `entity.too.large` detection, PostgreSQL connection failures (`ECONNREFUSED`, `ETIMEDOUT`, SQLSTATE class `08`, `57P01`–`57P03`, pool connection timeout) → 503 `SERVICE_UNAVAILABLE`, `application/problem+json`, `instance` without query string, `traceId` from the request, unexpected errors logged with stack and a generic body. Register it as `APP_FILTER` in src/app.module.ts (depends on T031)
- [X] T033 [P] [US2] Implement `validationExceptionFactory` (flatten nested errors → `FieldError[]`, throw `ValidationProblemException`) in src/common/validation/validation-exception.factory.ts and `createValidationPipe()` (`whitelist`, `forbidNonWhitelisted`, `transform`, implicit conversion off) in src/common/validation/validation.pipe.ts (research R8; depends on T031)
- [X] T034 [P] [US2] Implement the trace-id middleware in src/common/middleware/trace-id.middleware.ts (pattern `^[A-Za-z0-9._-]{1,128}$`, `randomUUID()` fallback, stores the id on the request, sets `X-Request-Id`) and a request type augmentation in src/common/http/request-context.ts (research R10)
- [X] T035 [P] [US2] Implement the request-logging middleware in src/common/middleware/request-logging.middleware.ts: one structured entry on response `finish` with `method`, path without query string, `status`, `durationMs`, `traceId`; never bodies or headers (FR-021)
- [X] T036 [US2] Extend `configureApp()` in src/app.setup.ts: trace-id then request-logging middleware first, JSON and urlencoded body parsers with `BODY_LIMIT`, `setGlobalPrefix('api')`, `enableVersioning({ type: URI, defaultVersion: '1' })`, global validation pipe (depends on T032–T035)
- [X] T037 [P] [US2] Implement documentation DTOs and the decorator: src/common/swagger/problem-details.dto.ts (`ProblemDetailsDto`, `FieldErrorDto`), src/common/swagger/api-problem-responses.decorator.ts (`@ApiProblemResponses(...statuses)` adding `application/problem+json` responses)
- [X] T038 [US2] Implement src/common/swagger/swagger.setup.ts: `DocumentBuilder` (title "Rentivo API", version from package.json, server `/api/v1`, `addBearerAuth()`), `SwaggerModule.setup('api/docs', …, { jsonDocumentUrl: 'api/docs-json' })` only when `AppConfig.swagger.enabled`; register `PaginationQueryDto`, `PageMetaDto`, `ProblemDetailsDto` and `FieldErrorDto` via `extraModels` so the shared shapes appear in the document before any paginated endpoint exists (FR-013); call it from `configureApp()` (depends on T036, T037)
- [X] T039 [US2] Log-redaction e2e test in test/errors.e2e-spec.ts (extra describe block): capture logger output while sending requests whose body and headers contain `password`, `authorization` and `cookie` values that trigger a 500; assert those values never appear in the captured output (FR-022, SC-008)

**Checkpoint**: US1 + US2 work. Every error the API can produce has the contract shape.

---

## Phase 5: User Story 3 — Health checks and self-protection (Priority: P2)

**Goal**: Liveness and readiness probes; CORS allow-list; security headers; rate limiting; graceful shutdown.

**Independent Test**: Quickstart scenarios 9–12.

### Tests for User Story 3 ⚠️

- [X] T040 [P] [US3] Health e2e tests in test/health.e2e-spec.ts: `GET /api/v1/health/live` → 200 `{status:'ok'}`; `GET /api/v1/health/ready` → 200 `{status:'ok',checks:{database:'up'}}`; a second test app whose `DataSource` is destroyed after init → ready 503 `SERVICE_UNAVAILABLE` within 10 s while live stays 200 and the body has no host, port or credentials; health routes never return 429 (SC-005)
- [X] T041 [P] [US3] Security e2e tests in test/security.e2e-spec.ts: preflight and simple requests from `http://localhost:3001` get `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`; `http://evil.test` gets no allow header; responses carry `X-Content-Type-Options: nosniff` and `X-Frame-Options`, and no `X-Powered-By`; with `THROTTLE_LIMIT=3`, the 4th request to the probe route is 429 `RATE_LIMITED` with a `Retry-After` header and Problem Details body

### Implementation for User Story 3

- [X] T042 [US3] Add helmet and CORS to `configureApp()` in src/app.setup.ts: `helmet()` with CSP disabled under `/api/docs` only; `enableCors({ origin: AppConfig.cors.origins, credentials: true, exposedHeaders: ['X-Request-Id','Retry-After'] })`; `app.set('trust proxy', AppConfig.http.trustProxy)` (research R12, FR-023, FR-024)
- [X] T043 [P] [US3] Implement src/common/rate-limit/rate-limit.module.ts: `ThrottlerModule.forRootAsync` (ttl/limit from `AppConfig.throttle`, tracker `req.ip`), `ThrottlerGuard` provider + `{ provide: APP_GUARD, useExisting: ThrottlerGuard }`; import it in src/app.module.ts (research R13, FR-025)
- [X] T044 [US3] Create the access-declaration decorator `@Public()` in src/common/decorators/public.decorator.ts (`SetMetadata(IS_PUBLIC_KEY, true)`, exported key for the global auth guard of feature 002; constitution IV). Implement src/modules/health/health.controller.ts (`@Public()`, `@Controller('health')`, `@SkipThrottle()`, `live()` returns a `LivenessDto` `{ status: 'ok' }`, `ready()` uses `TypeOrmHealthIndicator.pingCheck('database', { timeout: 1000 })` and maps the result to a `ReadinessDto` `{ status, checks: { database } }` (DTOs in src/modules/health/dto/health.dto.ts, documented with `@ApiOkResponse`), with `@ApiProblemResponses(503)`) and src/modules/health/health.module.ts with `TerminusModule.forRoot({ gracefulShutdownTimeoutMs: AppConfig.shutdownGraceMs })`; import it in src/app.module.ts (research R15, FR-027, FR-028, contracts/openapi.yaml `/health/*`)
- [ ] T045 [US3] Verify graceful shutdown of src/main.ts (shutdown hooks set in src/app.setup.ts) manually: start `npm run start:prod`, send SIGTERM (on Windows, Ctrl+C) during a slow request; the request completes, ready answers 503 during the grace period, the process exits 0 and database connections close (FR-029). Note the result in the stage report
  - **Not verified (2026-11-27):** Windows cannot deliver a graceful SIGTERM non-interactively (`taskkill`/`process.kill` terminate immediately). Shutdown hooks and the terminus grace period are configured; verify on Linux/container: `docker stop` or `kill -TERM <pid>` during a slow request.

**Checkpoint**: US1–US3 work; the API is safe to expose.

---

## Phase 6: User Story 4 — Shared building blocks (Priority: P3)

**Goal**: Base entities, pagination helpers and exact money arithmetic ready for later modules.

**Independent Test**: Unit tests for money and pagination pass; a test-only entity gets generated ids, timestamps and soft deletion (quickstart, automated checks).

### Tests for User Story 4 ⚠️

- [X] T046 [P] [US4] Money unit tests in src/common/money/money.spec.ts with at least 20 cases (SC-007): `0.10 + 0.20 = 0.30`; half-up percentage at `.005` boundaries (positive and negative); 12.5% of `1250.00`; negative amounts; largest and smallest 12-digit values; overflow; mixed-currency add/compare → error; invalid inputs (`'1.234'`, `'abc'`, `''`, `'1e5'`, `'--1'`) → error; `toString` always 2 decimals; `toJSON` matches contract `Money`. Constraints cite data-model.md §4 `Money.minor` and `Money.currency`
- [X] T047 [P] [US4] Pagination unit tests in src/common/pagination/pagination.spec.ts: defaults `page=1`, `pageSize=20`; DTO validation rejects `page=0`, `pageSize=101`, non-numeric values and a bad `sort` pattern (data-model.md §6 `PaginationQuery.page`, `PaginationQuery.pageSize`, `PaginationQuery.sort`); `buildPage` computes `totalPages` (0 when empty) and returns empty `data` past the last page; `parseSort` rejects fields not on the allow-list with a 422 `ValidationProblemException`
- [X] T048 [P] [US4] Base entity e2e test in test/base-entity.e2e-spec.ts: a test-only `ProbeRecord extends SoftDeletableEntity` (test/setup/probe-record.entity.ts, table created by the test in a dedicated schema) gets a UUID `id`, UTC `created_at`/`updated_at`, `updated_at` changes on update, `softDelete` sets `deleted_at` and hides the row from `find` (data-model.md §3 `AppBaseEntity.id`, `AppBaseEntity.createdAt`, `AppBaseEntity.updatedAt`, `SoftDeletableEntity.deletedAt`); a `@MoneyColumn()` value round-trips as an exact string

### Implementation for User Story 4

- [X] T049 [P] [US4] Implement `AppBaseEntity` and `SoftDeletableEntity` in src/database/base.entity.ts (data-model.md §3 `AppBaseEntity.id`, `AppBaseEntity.createdAt`, `AppBaseEntity.updatedAt`, `SoftDeletableEntity.deletedAt`; `timestamptz`, uuid default `gen_random_uuid()`)
- [X] T050 [P] [US4] Implement `Money` in src/common/money/money.ts and errors (`InvalidMoneyError`, `CurrencyMismatchError`, `MoneyOverflowError`) in src/common/money/money.errors.ts, all in bigint arithmetic (data-model.md §4 `Money.minor`, `Money.currency`; research R18)
- [X] T051 [US4] Implement `moneyAmountTransformer` and `@MoneyColumn()` (`numeric(14,2)`) in src/common/money/money-column.ts (data-model.md §4, persistence row; depends on T050)
- [X] T052 [P] [US4] Implement `PaginationQueryDto` in src/common/pagination/pagination-query.dto.ts (data-model.md §6 `PaginationQuery.page`, `PaginationQuery.pageSize`, `PaginationQuery.sort`; `@Type(() => Number)` and `@ValidateIf` per research R8), `PageMetaDto`/`Page<T>` in src/common/pagination/page.dto.ts, and helpers `toSkipTake`, `buildPage`, `parseSort` in src/common/pagination/pagination.ts (research R17)
- [X] T053 [P] [US4] Add barrel exports for shared building blocks in src/common/index.ts (errors, money, pagination, swagger decorator) and src/database/index.ts (base entities)

**Checkpoint**: All four stories are complete and independently tested.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T054 Merge contracts/openapi.yaml into ../shared/contracts/openapi.yaml (paths `/health/live`, `/health/ready`, headers `XRequestId`/`RetryAfter`, responses `MalformedRequest`/`PayloadTooLarge`/`RateLimited`/`ServiceUnavailable`/`InternalError`), bump `info.version` 0.2.0 → 0.3.0, and add the global and field error-code lists to ../shared/contracts/api-conventions.md §6 (constitution I)
- [X] T055 Compare the generated `/api/docs-json` with ../shared/contracts/openapi.yaml for the health paths and error responses; fix any mismatch in decorators (constitution I)
- [X] T056 [P] Rewrite README.md: prerequisites (Node ≥ 24.11, PostgreSQL 17 on port 3000), database and role creation SQL from quickstart.md, `.env` setup, scripts (dev, build, migrations, tests), folder layout, links to the constitution and shared contracts (SC-001)
- [X] T057 [P] Update AGENTS.md project paragraph: remove the `AppController`/`AppService` sample mention; describe `configureApp()`, the `src/` layout, the migration scripts, and the e2e database requirement
- [X] T058 Run the quality gates and fix every failure: `npm run lint`, `npx tsc --noEmit -p tsconfig.json`, `npm test`, `npm run test:e2e`, `npm run build`, `npm run format` (SC-009)
- [X] T059 Run the manual quickstart.md scenarios 1–13 against the local server, measure health/docs p95 with 100 sequential requests (SC-006), and write the stage report (work done, files, dependencies, tests, remaining items, limitations)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies
- **Foundational (Phase 2)**: depends on Setup; blocks all stories
- **US1 (Phase 3)**: depends on Foundational
- **US2 (Phase 4)**: depends on Foundational; its e2e tests boot `AppModule`, which includes the database module from US1, so run it after US1
- **US3 (Phase 5)**: depends on US1 (readiness needs the database) and US2 (429/503 bodies come from the Problem Details filter)
- **US4 (Phase 6)**: unit parts (T046, T047, T049–T053) depend only on Foundational; T048 needs US1's harness and migrations; T047's 422 case uses `ValidationProblemException` from US2
- **Polish (Phase 7)**: depends on all stories

### Within Each Story

- Tests are written first and must fail
- Types and helpers before the filter, pipe and middleware; middleware before `configureApp` wiring
- Module wiring in src/app.module.ts and src/app.setup.ts is sequential (same files)

### Parallel Opportunities

- Setup: T003, T004, T005, T006 together after T001–T002
- Foundational: T010 and T013 alongside T007–T009
- US1: T015–T018 together; T019 alongside the tests
- US2: T026–T030 together; then T031, T034, T035, T037 together; T033 after T031
- US3: T040, T041 together; T043 before T044 (both edit src/app.module.ts)
- US4: everything marked [P] (T046, T047, T048, T049, T050, T052, T053) can run together; T051 after T050

---

## Parallel Example: User Story 2

```bash
# Tests first, together:
Task: "Validation flattener unit tests in src/common/validation/validation-exception.factory.spec.ts"
Task: "Problem mapping unit tests in src/common/errors/problem-details.spec.ts"
Task: "Trace-id middleware unit tests in src/common/middleware/trace-id.middleware.spec.ts"
Task: "Errors e2e tests in test/errors.e2e-spec.ts"
Task: "Docs e2e tests in test/docs.e2e-spec.ts"

# Independent building blocks, together:
Task: "Problem Details types and exceptions in src/common/errors/"
Task: "Trace-id middleware in src/common/middleware/trace-id.middleware.ts"
Task: "Request-logging middleware in src/common/middleware/request-logging.middleware.ts"
Task: "Swagger DTOs and decorator in src/common/swagger/"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 Setup → Phase 2 Foundational
2. Phase 3 US1 → **stop and validate** quickstart scenarios 1–4
3. The API starts correctly configured and migrations work

### Incremental Delivery

1. US1 → configured, connected API (MVP)
2. US2 → contract-conformant responses and docs (needed before any frontend work)
3. US3 → safe to expose (probes, CORS, headers, rate limits)
4. US4 → building blocks ready for feature 002 (authentication)

### Prerequisite outside the codebase

Create the `rentivo` role and the `rentivo` and `rentivo_test` databases (quickstart.md) before T018, T024 and every e2e test. This needs the PostgreSQL superuser password, so the project owner runs it once.

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- Every task lists its file path; constrained fields cite data-model.md
- Stop at each checkpoint to validate the story
- Commit after each phase (only when the project owner asks for commits)
