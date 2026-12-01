# Research: Platform Foundation (001)

All decisions below were checked against the installed project (NestJS 12, ESM, Vitest 4,
Node 26.13), the NestJS agent skills in `.claude/skills/` (recipes verified on Nest 12.5), and
the npm registry on 2026-11-27. No `NEEDS CLARIFICATION` items remain.

## R1. ORM, driver and versions

- **Decision**: `@nestjs/typeorm` 12.0.x + `typeorm` 1.1.x + `pg` 8.x (`@types/pg` dev).
- **Rationale**: Constitution III mandates TypeORM. `@nestjs/typeorm` 12.0.3 peers on
  `typeorm ^0.3 || ^1`; TypeORM 1.1.3 supports ESM and needs Node `>=24.11` (we run 26.13).
- **Alternatives**: Prisma, Drizzle — rejected by the constitution.

## R2. Registering the connection with validated config

- **Decision**: `TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory })` with
  `autoLoadEntities: true`, `synchronize: false` (hard-coded, not configurable),
  `migrationsRun: false`, `namingStrategy: SnakeNamingStrategy` (project-local), pool via
  `extra: { max: DATABASE_POOL_MAX, connectionTimeoutMillis, idleTimeoutMillis }`,
  `retryAttempts`/`retryDelay` for startup backoff.
- **Rationale**: The `nestjs-production` skill notes that `process.env` read inside another
  module's `forRoot({...})` is `undefined` when `ConfigModule` validates; `forRootAsync` with
  `ConfigService` avoids it. `synchronize` is never a setting so it cannot be switched on by
  mistake (spec FR-006). Migrations are a release step (`migration:run`), not run at boot, so
  several instances never race (spec edge case "two operators run migrations").
- **Alternatives**: `migrationsRun: true` at boot — rejected (multi-instance races; schema change
  hidden in startup). `synchronize` in development — rejected by FR-006.
- **Edge case — DB down at startup**: with `retryAttempts`, Nest's TypeORM module blocks app
  bootstrap while retrying, so liveness would not answer. Decision: keep `retryAttempts` small
  (default 10 × 3 s) so a slow database delays startup briefly; if it is still down, the process
  exits non-zero and the orchestrator restarts it. Readiness covers outages *after* startup.
  This refines the spec edge case ("the API starts but reports not ready") — see
  "Spec deviations" at the end.

## R3. Snake-case naming without a new dependency

- **Decision**: A ~40-line `SnakeNamingStrategy extends DefaultNamingStrategy` in
  `src/database/snake-naming.strategy.ts` with unit tests.
- **Rationale**: Contract §2 requires snake_case tables/columns while entity properties stay
  camelCase. The popular `typeorm-naming-strategies` package is unmaintained and targets 0.3;
  a small local class avoids an unnecessary dependency (master spec §22).
- **Alternatives**: explicit `name:` on every column — rejected (error-prone, noisy).

## R4. Migrations tooling in an ESM + decorators project

- **Decision**: A standalone `src/database/data-source.ts` exporting `new DataSource({...})`
  built from the same `buildTypeOrmOptions(env)` function the app uses. Scripts run the
  TypeORM CLI against the **compiled** file:
  all through one wrapper, `scripts/migration.mjs <generate|create|run|revert|show> [Name]`,
  which builds when needed and spawns
  `node --env-file=.env node_modules/typeorm/cli.js migration:<cmd> -d <dist data-source.js>`
  (plus `src/database/migrations/<Name>` for generate/create). Usage:
  `npm run migration:create -- InitPlatform`. A wrapper is used because npm runs scripts in
  `cmd.exe` on Windows, where shell variables such as `$npm_config_name` do not expand.
  Migration classes live in `src/database/migrations/*.ts` and are compiled with the app;
  the data source globs `dist/.../database/migrations/*.js`.
- **Rationale**: TypeORM 1.1.3 ships `typeorm`, `typeorm-ts-node-esm` and
  `typeorm-ts-node-commonjs` CLIs; the `-d <dataSource>` option is unchanged. Node's built-in
  TypeScript stripping cannot run decorators and `ts-node` is not installed; running the CLI on
  `dist/` needs no new tool and tests exactly what production runs. The CLI loads env through
  `node --env-file=.env` (Node built-in), matching `nest start --env-file .env`.
- **Alternatives**: `typeorm-ts-node-esm` + `ts-node` — rejected (extra dependency, ESM loader
  fragility). `tsx` — cannot emit decorator metadata.
- **Concurrent runs**: TypeORM's PostgreSQL migration executor runs pending migrations inside a
  transaction (`transaction: 'all'`); a second runner blocks on the `migrations` table lock and
  then finds nothing pending. **Verified 2026-11-27 (T024)** on PostgreSQL 17: show → revert →
  two concurrent `migration:run` processes → one applied InitPlatform, the other reported "No
  migrations are pending"; one row in `migrations`. Each run also rebuilds first, so exact overlap
  of the two CLI calls is likely but not proven. No CLI flag changes were needed.

## R5. Initial migration

- **Decision**: `InitPlatform` migration: `CREATE EXTENSION IF NOT EXISTS "pgcrypto"` (for
  `gen_random_uuid()`; built into PG 13+ but harmless) and `CREATE EXTENSION IF NOT EXISTS
  btree_gist` (needed later for booking exclusion constraints, constitution III). `down()` drops
  nothing that later migrations may use — it drops only the extensions it created when no
  dependent objects exist.
- **Rationale**: FR-008 — migrations must run on an empty database and the history must start
  from a known baseline. `btree_gist` now avoids a superuser-only step in the bookings feature.
- **Alternatives**: no initial migration — rejected (SC-004 needs a revert/re-apply check).

## R6. Configuration validation

- **Decision**: `ConfigModule.forRoot({ isGlobal: true, cache: true, validate })` where
  `validate` uses class-validator + class-transformer (`plainToInstance(EnvironmentVariables,
  config, { enableImplicitConversion: true })` → `validateSync`) and throws one error listing
  every invalid key **by name only** (values never printed). A typed `AppConfig` accessor
  wraps `ConfigService` so the rest of the code never reads `process.env`.
- **Rationale**: Nest's documented "custom validate function" pattern; reuses class-validator,
  already required by constitution V, instead of adding Zod to the backend.
- **Production rule (FR-003)**: when `NODE_ENV=production`, JWT secrets must be ≥ 32 chars and
  not equal to `change_me`; `SWAGGER_ENABLED` defaults to `false`.

## R7. Global prefix, versioning, 404s

- **Decision**: `app.setGlobalPrefix('api')` + `app.enableVersioning({ type: VersioningType.URI,
  defaultVersion: '1' })`. No `VERSION_NEUTRAL`, so `/api/x` (unversioned) is a 404. Health is a
  normal versioned controller at `/api/v1/health/{live,ready}` (spec assumption), not excluded
  from the prefix.
- **Rationale**: Spec FR-010/FR-011 and contract §1. The skill's alternative (health at root,
  excluded from prefix) was considered but the spec fixes the versioned paths.

## R8. Validation → 422 Problem Details

- **Decision**: Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true,
  transform: true, transformOptions: { enableImplicitConversion: false },
  exceptionFactory })` where `exceptionFactory` flattens nested `ValidationError`s into
  `{ field: 'address.city', code, message }` and throws a `ValidationProblemException` (422).
  Constraint names map to stable codes (`isString` → `INVALID_TYPE`, `min`/`max` →
  `OUT_OF_RANGE`, `isNotEmpty`/`isDefined` → `REQUIRED`, `whitelistValidation` →
  `UNKNOWN_FIELD`, otherwise UPPER_SNAKE of the constraint name). Optional fields use
  `@ValidateIf((_, v) => v !== undefined)` rather than `@IsOptional()` (skill: `@IsOptional`
  lets `null` through).
- **Rationale**: Contract §6/§8; Nest's default is 400 with string messages. Query numbers need
  `@Type(() => Number)` explicitly (implicit conversion off avoids surprises like `"abc"` → NaN
  passing type checks).

## R9. Problem Details filter and error codes

- **Decision**: One `@Catch()` `ProblemDetailsFilter` registered via `APP_FILTER`. It builds
  `{ type, title, status, detail, instance, code, traceId, errors? }` with content type
  `application/problem+json`. Mapping:
  | Source | Status | Code |
  | --- | --- | --- |
  | body-parser `entity.parse.failed` (arrives as `BadRequestException`) | 400 | `MALFORMED_REQUEST` |
  | body-parser `entity.too.large` / `PayloadTooLargeException` | 413 | `PAYLOAD_TOO_LARGE` |
  | `NotFoundException` (incl. unmatched route) | 404 | `NOT_FOUND` |
  | `ValidationProblemException` | 422 | `VALIDATION_ERROR` |
  | `ThrottlerException` | 429 | `RATE_LIMITED` (header `Retry-After` already set) |
  | Terminus `ServiceUnavailableException` | 503 | `SERVICE_UNAVAILABLE` |
  | `AppException(status, code, detail)` (for later features) | any | its own code |
  | other `HttpException` | its status | derived from status (`FORBIDDEN`, `CONFLICT`, …) |
  | PostgreSQL connection failure (`ECONNREFUSED`, `ETIMEDOUT`, SQLSTATE class `08`, `57P01`–`57P03`, pool connect timeout; found on the error or its `driverError`/`cause`) | 503 | `SERVICE_UNAVAILABLE` |
  | anything else | 500 | `INTERNAL_ERROR` (logged with stack, generic body) |
  `type` = `https://rentivo.app/problems/<kebab-case code>`.
- **Rationale**: Skill confirms guards (throttler) and pipes throw `HttpException`s and that
  headers set before the throw survive into the filter.

## R10. Trace id

- **Decision**: Express middleware (registered first in `main.ts` / `configureApp`) that accepts
  an incoming `X-Request-Id` only if it matches `^[A-Za-z0-9._-]{1,128}$`, otherwise generates
  `randomUUID()`, stores it on `req`, and sets the `X-Request-Id` response header. The filter and
  request logger read it from `req`.
- **Rationale**: Skill: an interceptor runs after guards, so 401/403/429 responses would lack the
  header; middleware runs first. NestJS Observe adopts a well-formed incoming `x-request-id` as
  its trace id, so local logs and Observe traces correlate.

## R11. Structured logging and redaction

- **Decision**: Built-in `ConsoleLogger({ json: true, redact: [...] })` as the app logger, with
  redact keys `password`, `newPassword`, `currentPassword`, `token`, `accessToken`,
  `refreshToken`, `secret`, `authorization`, `cookie`, `set-cookie`, `cardNumber`, `cvv`,
  `accountNumber`. In development `json` is switchable (`LOG_FORMAT=pretty|json`). A
  `RequestLoggingMiddleware` logs one entry per finished request (`method`, `path` without query
  string, `status`, `durationMs`, `traceId`) — never bodies or headers.
- **Rationale**: Skill: `redact` masks params/objects, not interpolated strings; logging no
  bodies/headers by default plus key-based redaction satisfies FR-022/SC-008 with no new
  dependency.
- **Alternatives**: pino/nestjs-pino — rejected (extra dependency, built-in suffices now).

## R12. Security headers and CORS

- **Decision**: `helmet` 8.x via `app.use(helmet())` (CSP off for the JSON API except on
  `/api/docs`, where Swagger UI needs inline scripts — use helmet's defaults only for non-docs
  paths), `app.disable('x-powered-by')`. CORS: `app.enableCors({ origin: allowlist from
  CORS_ORIGINS (comma-separated, default FRONTEND_URL), credentials: true, exposedHeaders:
  ['X-Request-Id', 'Retry-After'] })`.
- **Rationale**: Nest's security docs recommend helmet; there is no first-party alternative
  (checked the list in `AGENTS.md`). One small, widely used dependency — recorded in Complexity
  Tracking. The skill warns `enableCors()` without options allows every origin.

## R13. Rate limiting

- **Decision**: `@nestjs/throttler` 6.8 in a `RateLimitModule` with `ThrottlerModule.forRootAsync`
  (ttl/limit from config, default 60 000 ms / 100), `getTracker: (req) => req.ip`,
  registered as `ThrottlerGuard` provider + `{ provide: APP_GUARD, useExisting: ThrottlerGuard }`
  so e2e tests can override it. `@SkipThrottle()` on health. `TRUST_PROXY` (default off) maps
  to `app.set('trust proxy', value)`.
- **Rationale**: Skill recipes (unnamed throttler sends plain `Retry-After`; `useExisting`
  makes the guard overridable). When auth lands, the module moves after
  `AuthenticationModule` to track per user (noted for feature 002).
- In-memory storage is acceptable for a single instance (spec assumption); Redis storage is a
  later decision.

## R14. Body size

- **Decision**: `NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false })` is
  not needed; use `app.useBodyParser('json', { limit: BODY_LIMIT })` (default `1mb`) and
  `urlencoded` likewise. `rawBody: true` is enabled now so the payments feature can verify
  webhook signatures without changing bootstrap.

## R15. Health checks

- **Decision**: `@nestjs/terminus` 12.2 `TerminusModule.forRoot({ gracefulShutdownTimeoutMs:
  SHUTDOWN_GRACE_MS })`; `live` returns `{ status: 'ok' }` with no dependencies; `ready` uses
  `TypeOrmHealthIndicator.pingCheck('database', { timeout: 1000 })` and `@HealthCheck()`,
  which throws `ServiceUnavailableException` (→ filter → 503 Problem Details whose `detail`
  names the failing check, never connection strings). Observe ignores `/api/v1/health/*`.
- **Rationale**: Skill recipe; terminus also flips readiness to 503 during graceful shutdown
  (FR-029).

## R16. OpenAPI

- **Decision**: `@nestjs/swagger` 12.1 with the **Swagger CLI plugin** enabled in
  `nest-cli.json` (`"plugins": [{ "name": "@nestjs/swagger", "options": { "introspectComments":
  true, "classValidatorShim": true } }]`) so DTO properties are documented from their types and
  class-validator decorators. `SwaggerModule.setup('api/docs', app, factory, { jsonDocumentUrl:
  'api/docs-json' })`, mounted only when `SWAGGER_ENABLED`. Shared components (ProblemDetails,
  PageMeta, Money) are declared as response DTO classes in `src/common/` so Swagger and code use
  the same definitions; standard error responses are attached with a reusable
  `@ApiProblemResponses()` decorator.
- **Rationale**: Contract I requires Swagger to match `openapi.yaml`; skill confirms class-validator
  DTOs need the plugin or `@ApiProperty()`. Verified during implementation that the plugin works
  with the Nest 12 CLI's ESM build (task in tasks.md); fallback: explicit `@ApiProperty()`.

## R17. Pagination

- **Decision**: Offset pagination exactly as contract §7: `PaginationQueryDto { page = 1;
  pageSize = 20 (1–100); sort?: string matching ^-?[a-zA-Z][a-zA-Z0-9]*$ }`, `Page<T>` =
  `{ data: T[]; meta: PageMeta }`, plus `toSkipTake()` and `buildPage(items, total, query)`
  helpers. Each endpoint whitelists its sortable fields (helper `parseSort(sort, allowed)` →
  TypeORM `order` object, 422 on unknown field).
- **Rationale**: The shared contract is binding and the frontend needs `totalPages`. The skill's
  cursor-paging advice is noted; a cursor variant can be added later for very large feeds
  (e.g. messages) through a contract change.

## R18. Money helper

- **Decision**: `Money` value object in `src/common/money/` backed by **`bigint` minor units**
  (centavos), immutable, with `Money.of('1250.00', 'PHP')`, `Money.fromMinor(125000n, 'PHP')`,
  `add`, `subtract`, `multiply(quantity: integer)`, `percentage(rate: string)` (rate as a
  decimal string such as `'12.5'`, computed in bigint with half-up rounding at 2 decimals),
  `allocate`-free for now, `compare`/`equals`/`isNegative`, `toString()` → `'1250.00'`,
  `toJSON()` → `{ amount, currency }`. Also a TypeORM column transformer
  `moneyAmountTransformer` mapping `NUMERIC(14,2)` strings ↔ decimal strings, and a
  `@MoneyColumn()` helper decorator (`type: 'numeric', precision: 14, scale: 2`).
  Bounds: |amount| < 10^12 (12 integer digits, matching NUMERIC(14,2)).
- **Rationale**: Constitution VIII and contract §3; `pg` returns NUMERIC as strings (skill);
  bigint gives exact arithmetic with zero dependencies. Half-up = round half away from zero for
  negatives too (documented; e.g. refunds).
- **Alternatives**: `decimal.js`/`big.js` — rejected (dependency for operations bigint covers).

## R19. Base entity

- **Decision**: Abstract `BaseEntity`-style class `AppBaseEntity` (name avoids clashing with
  TypeORM's `BaseEntity`) with `@PrimaryGeneratedColumn('uuid') id`,
  `@CreateDateColumn({ type: 'timestamptz' }) createdAt`,
  `@UpdateDateColumn({ type: 'timestamptz' }) updatedAt`; and `SoftDeletableEntity extends
  AppBaseEntity` adding `@DeleteDateColumn({ type: 'timestamptz' }) deletedAt`. Entities opt in
  to soft deletion by extending the second class.
- **Rationale**: Master spec §16 ("deletedAt where soft deletion is appropriate"); timestamptz
  per constitution III (UTC).
- Verified by an integration test with a test-only entity on a test schema (not a migration in
  the app), satisfying US4 scenario 3 without adding business tables.

## R20. Testing strategy

- **Decision**:
  - Unit (`*.spec.ts`, no DB): Money (≥ 20 cases, SC-007), config validation (each required
    key, production secret rule), naming strategy, problem mapping, validation flattening,
    pagination helpers, trace id middleware.
  - E2E (`test/*.e2e-spec.ts`): boot the real `AppModule` through a shared
    `configureApp(app)` (same middleware, pipes, prefix, versioning, CORS, helmet as `main.ts`)
    against a **real PostgreSQL test database** (`rentivo_test` on port 3000, env from
    `.env.test`), migrations applied in `globalSetup`. Covers 400/404/413/422/429/500/503
    shapes, CORS allow/deny, security headers, health live/ready (ready 503 via a second test app
    whose `DataSource` is destroyed after init — an app pointed at an unreachable port would
    never finish booting because of R2's startup retries), docs on/off, base entity behaviour,
    log redaction (capture logger output).
  - Startup failure scenarios tested by spawning `node dist/main.js` with bad env and asserting
    exit code + stderr (no secret values).
- **Rationale**: Constitution VI requires real PostgreSQL for invariants; vitest `globalSetup`
  keeps migrations once per run.

## R21. Lint rule alignment

- **Decision**: Turn `typescript/no-explicit-any` to `"error"` in `.oxlintrc.json`.
- **Rationale**: Constitution stack rule "TypeScript strict, no `any`"; the scaffold had it off.

## R22. Packages to add

| Package | Version | Kind | Why |
| --- | --- | --- | --- |
| `@nestjs/config` | ^12.1.1 | dep | config + validation (R6) |
| `@nestjs/typeorm` | ^12.0.3 | dep | ORM integration (R1) |
| `typeorm` | ^1.1.3 | dep | ORM + migrations CLI (R1, R4) |
| `pg` | ^8.23.1 | dep | PostgreSQL driver |
| `@nestjs/swagger` | ^12.1.3 | dep | OpenAPI (R16) |
| `@nestjs/terminus` | ^12.2.0 | dep | health (R15) |
| `@nestjs/throttler` | ^6.8.0 | dep | rate limiting (R13) |
| `class-validator` | ^0.15.1 | dep | DTO + env validation (R6, R8) |
| `class-transformer` | ^0.5.1 | dep | DTO transformation |
| `helmet` | ^8.3.0 | dep | security headers (R12) |
| `@types/pg` | ^8.23.1 | dev | types |

Not added: Redis/cache-manager, bullmq, event-emitter, zod (backend), pino, decimal libraries.

## Spec deviations (to confirm at `/speckit-analyze`)

1. **DB unreachable at startup** (spec edge case 1): the plan retries for ~30 s then exits
   non-zero instead of serving liveness while not ready, because `@nestjs/typeorm` blocks
   bootstrap until the connection exists; a custom lazy connection would add complexity for
   little gain since orchestrators restart failed processes. Readiness still turns 503 for
   outages after startup (SC-005). Spec edge case text is updated accordingly in `spec.md`.
