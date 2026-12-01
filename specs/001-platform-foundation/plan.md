# Implementation Plan: Platform Foundation

**Branch**: `001-platform-foundation` | **Date**: 2026-11-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-platform-foundation/spec.md`

## Summary

Turn the NestJS 12 starter into the Rentivo API base: validated configuration, PostgreSQL 17 on
port 3000 through TypeORM 1.1 with CLI migrations (no `synchronize`), `/api/v1` routing, Swagger at
`/api/docs`, one Problem Details error pipeline (422 validation, 429 rate limit, 503 readiness,
generic 500), request trace ids, redacted JSON logs, helmet + allow-listed CORS, liveness and
readiness probes, and shared building blocks (base entity, pagination, exact `Money`). No business
tables. Decisions and evidence: [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js 26.13 (≥ 24.11 required by TypeORM 1.1), ESM

**Primary Dependencies**: NestJS 12 (`@nestjs/common|core|platform-express`), `@nestjs/config`,
`@nestjs/typeorm` + `typeorm` 1.1 + `pg`, `@nestjs/swagger`, `@nestjs/terminus`,
`@nestjs/throttler`, `class-validator`, `class-transformer`, `helmet`; existing `@nestjs/observe`

**Storage**: PostgreSQL 17 on `localhost:3000`, databases `rentivo` and `rentivo_test`

**Testing**: Vitest 4 (unit `*.spec.ts`; e2e `test/*.e2e-spec.ts` with Supertest against a real
PostgreSQL test database)

**Target Platform**: Linux container or Windows dev machine; stateless HTTP service

**Project Type**: web-service (REST API, consumed by web and future mobile clients)

**Performance Goals**: health/docs p95 < 200 ms locally (SC-006); readiness reflects DB state
within 10 s (SC-005)

**Constraints**: no floats for money; no `synchronize`; no secrets in VCS or logs; body ≤ 1 MB
default; single instance (in-memory rate-limit counters)

**Scale/Scope**: foundation only — ~35 source files, 2 HTTP endpoints, 1 migration

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Pre-research | Post-design |
| --- | --- | --- | --- |
| I. Contract-first | Endpoints, errors, headers defined before code; merged into shared `openapi.yaml`; Swagger matches | PASS (spec FR-010–019) | PASS — [contracts/openapi.yaml](contracts/openapi.yaml); merge into `../shared/contracts/openapi.yaml` (0.2.0 → 0.3.0) and error-code list into `api-conventions.md` §6 are tasks |
| II. Modular architecture | `common/ config/ database/ modules/`; thin controllers; first-party packages first | PASS | PASS — structure below; only non-first-party runtime dep is `helmet` (justified) |
| III. Data integrity / TypeORM | TypeORM only, migrations, `synchronize` off, snake_case, UUID, timestamps, indexes listed | PASS | PASS — `synchronize` hard-coded `false`; `InitPlatform` migration; naming strategy; base entities; no tables → no indexes this feature |
| IV. Security / authz | Every endpoint declares access; secrets from validated env; CORS allow-list; security headers | PASS | PASS — both endpoints explicitly declared `@Public()` (decorator added now, honoured by the deny-by-default guard in feature 002); production secret rule; helmet; CORS allow-list |
| V. Validation & errors | class-validator DTOs, global `ValidationPipe` (whitelist, forbid, transform), Problem Details filter, error codes listed | PASS | PASS — R8/R9; codes in data-model §5 and contract |
| VI. Tests | Focused unit + e2e on real PostgreSQL | PASS | PASS — R20; mandatory areas for this feature: errors, validation, rate limit, health, money |
| VII. Observability / simplicity | Structured logs, redaction, Observe kept, no speculative infra | PASS | PASS — no Redis/queues; ConsoleLogger JSON |
| VIII. Financial correctness | Money exact, NUMERIC(14,2), decimal strings | PASS | PASS — bigint `Money`, `@MoneyColumn()`; no ledger effects in this feature |

No violations. One justified dependency below.

## Project Structure

### Documentation (this feature)

```text
specs/001-platform-foundation/
├── plan.md              # this file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   └── openapi.yaml     # Phase 1 — health endpoints, shared error responses, codes
├── checklists/
│   └── requirements.md  # spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root: `rentivo-backend/`)

```text
src/
├── main.ts                          # bootstrap: logger, configureApp(), listen(PORT)
├── app.module.ts                    # Observe, Config, Database, RateLimit, Health
├── app.setup.ts                     # configureApp(app): trace-id + request-log middleware,
│                                    #   helmet, CORS, body limits, prefix, versioning,
│                                    #   ValidationPipe, Swagger, shutdown hooks (shared with e2e)
├── observe.ts                       # createObserveModule() (moved out of app.module.ts)
├── config/
│   ├── environment.ts               # EnvironmentVariables class + validate()
│   ├── app-config.ts                # typed AppConfig accessor (injectable)
│   └── config.module.ts             # ConfigModule.forRoot wrapper, exports AppConfig
├── database/
│   ├── database.module.ts           # TypeOrmModule.forRootAsync
│   ├── typeorm-options.ts           # buildTypeOrmOptions(env) — shared by app + CLI
│   ├── data-source.ts               # DataSource for the TypeORM CLI
│   ├── snake-naming.strategy.ts
│   ├── base.entity.ts               # AppBaseEntity, SoftDeletableEntity
│   └── migrations/
│       └── <ts>-InitPlatform.ts
├── common/
│   ├── decorators/                  # public.decorator.ts (@Public — access declaration, constitution IV)
│   ├── errors/                      # AppException, ValidationProblemException,
│   │                                #   problem-details.ts (types, code map), problem-details.filter.ts
│   ├── validation/                  # validation-pipe.factory.ts (flatten → FieldError[])
│   ├── middleware/                  # trace-id.middleware.ts, request-logging.middleware.ts
│   ├── logging/                     # logger.factory.ts (ConsoleLogger + redact keys)
│   ├── pagination/                  # pagination-query.dto.ts, page.dto.ts, pagination.ts helpers
│   ├── money/                       # money.ts, money.errors.ts, money-column.ts (transformer)
│   ├── swagger/                     # swagger.setup.ts, api-problem-responses.decorator.ts,
│   │                                #   problem-details.dto.ts
│   └── rate-limit/                  # rate-limit.module.ts
└── modules/
    └── health/                      # health.module.ts, health.controller.ts, dto/health.dto.ts

scripts/
└── migration.mjs                    # cross-platform wrapper for the TypeORM migration CLI

test/
├── setup/                           # global-setup.ts (load .env.test, run migrations),
│                                    #   create-test-app.ts, test-only controller/entity
├── errors.e2e-spec.ts               # 400/404/413/422/500 shapes, trace id
├── security.e2e-spec.ts             # CORS, headers, rate limit 429
├── health.e2e-spec.ts               # live/ready, ready 503 on unreachable DB
├── docs.e2e-spec.ts                 # /api/docs on/off
├── database.e2e-spec.ts             # InitPlatform migration applied / reverted / re-applied
├── base-entity.e2e-spec.ts          # base entity fields + soft delete, money column
└── startup.e2e-spec.ts              # spawn dist/main.js with bad env → exit code, no secrets

(root) .env.example, .env.test.example, README.md (setup), .oxlintrc.json (no-explicit-any: error),
nest-cli.json (swagger plugin), package.json (deps + migration scripts), vitest.config.e2e.ts
(globalSetup, sequential files)
```

Removed: `src/app.controller.ts`, `src/app.service.ts`, `src/app.controller.spec.ts`,
`test/app.e2e-spec.ts` (sample Hello World — FR-011).

**Structure Decision**: Single NestJS service following constitution II. Cross-cutting code
in `src/common/`, configuration in `src/config/`, persistence infrastructure in `src/database/`,
the only feature module (`health`) in `src/modules/`. Later features add `src/modules/<domain>/`
with their own `entities/`. `configureApp()` is the single place where HTTP behaviour is set so
e2e tests exercise exactly what `main.ts` runs.

## Delivery Order (input for `/speckit-tasks`)

1. Dependencies, config validation, `.env.example` (US1)
2. Database module, naming strategy, data source, migration scripts, `InitPlatform` (US1)
3. Error pipeline, validation pipe, trace id, logging, prefix/versioning, remove sample (US2)
4. Swagger + plugin, shared doc DTOs (US2)
5. Helmet, CORS, rate limit, body limits, health, shutdown (US3)
6. Base entities, pagination, Money (US4)
7. Contract merge into `shared/`, README, quality gates (lint, tsc, unit, e2e, build)

## Complexity Tracking

| Item | Why Needed | Simpler Alternative Rejected Because |
| --- | --- | --- |
| `helmet` (non-first-party dependency) | FR-024 security headers; recommended by Nest's security docs | Hand-written header middleware would duplicate a maintained, audited list of headers |
| Local `SnakeNamingStrategy` (~40 lines) | Contract §2 snake_case columns | `typeorm-naming-strategies` is unmaintained and targets TypeORM 0.3; per-column `name:` is error-prone |
| Migrations run from compiled `dist/` | ESM + decorators; no ts-node | `typeorm-ts-node-esm` needs `ts-node` and an ESM loader; Node type-stripping can't run decorators |
