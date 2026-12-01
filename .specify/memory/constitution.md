<!--
Sync Impact Report
- Version change: 1.0.0 → 2.0.0 (MAJOR: principles redefined to match the Rentivo master
  specification)
- Modified principles:
  - II. Modular NestJS Architecture — module list expanded to the full domain map; fixed folder
    layout (`common/`, `config/`, `database/`, `modules/`); Prisma service → TypeORM repositories
  - III. Data Integrity with PostgreSQL & Prisma → III. Data Integrity with PostgreSQL & TypeORM
    (REDEFINED: TypeORM is the only ORM; money stored as NUMERIC; `synchronize` forbidden outside
    throwaway local DBs; locking rules for bookings and payouts)
  - IV. Secure Authentication & Role-Based Authorization → IV. Secure Authentication, Multi-Role
    & Permission-Based Authorization (REDEFINED: multi-role accounts, business-scoped roles,
    permissions, subscription feature gating, session/device management)
  - V. Validation & Consistent Errors (REDEFINED: Zod → class-validator/class-transformer DTOs)
  - VI. Test Coverage of Behaviour — mandatory areas expanded (affiliates, commissions,
    suspended users, business permissions)
  - VII. Observability & Simplicity → VII. Observability, Performance & Simplicity (expanded)
- Added sections: VIII. Financial Correctness & Auditability
- Removed sections: none
- Templates reviewed (read at runtime, not modified): plan-template.md, spec-template.md,
  tasks-template.md, checklist-template.md — no edits required
- Shared contract impact: ../shared/contracts/api-conventions.md bumped to 2.0.0 (roles, money,
  validation, entity naming) in the same change set
- Deferred TODOs: payment provider choice (payments feature spec); Redis introduced only when a
  plan justifies it
-->

# Rentivo API Constitution

Rentivo ("Rent More. Own Less.") is a multi-vendor rental marketplace SaaS. This constitution
governs `rentivo-backend`, the NestJS REST API that serves both the web app and a future mobile
app. Its sibling `rentivo-frontend` (Next.js) has its own constitution; both are bound by the
shared contract in `../shared/contracts/`.

## Core Principles

### I. Contract-First, Client-Independent API

- The API contract in `../shared/contracts/` (`api-conventions.md` + `openapi.yaml`) is binding.
  Every endpoint MUST follow its URL, naming, auth, pagination, date, money and error rules.
- The API MUST NOT depend on Next.js or any web-only behaviour; every capability is usable by a
  mobile client with the same endpoints and payloads.
- Each feature plan MUST produce `specs/NNN-feature/contracts/` describing every new or changed
  endpoint (request, response, error codes, required role/permission) **before** implementation.
- After the plan is approved, those endpoints and schemas MUST be merged into
  `../shared/contracts/openapi.yaml` in the same change set, bumping `info.version`.
- Breaking changes MUST use a new version path (`/api/v2`) or a documented deprecation window.
- Every endpoint is documented with `@nestjs/swagger` (served at `/api/docs`), and the generated
  document MUST match `openapi.yaml`.

Rationale: web and mobile clients build only against the shared contract.

### II. Modular NestJS Architecture

- Folder layout is fixed: `src/common/` (decorators, filters, guards, interceptors, middleware,
  utils), `src/config/`, `src/database/` (data source, migrations), `src/modules/<domain>/`.
- One Nest module per bounded domain: `auth`, `users`, `roles`, `businesses`, `categories`,
  `listings`, `bookings`, `payments`, `affiliates`, `subscriptions`, `reviews`, `favorites`,
  `notifications`, `messages`, `admin`. A module's entities live inside that module
  (`modules/<domain>/entities/`).
- Controllers are thin: routing, DTO binding, auth metadata, response mapping. Business rules live
  in services; data access uses TypeORM repositories or a `DataSource`/`EntityManager` inside
  transactions. No module reaches into another module's internals — it imports the exported
  provider.
- Cross-module side effects (e.g. "booking confirmed → notify owner", "booking completed →
  affiliate commission") use events (`@nestjs/event-emitter`) or queues, not direct calls into
  unrelated modules.
- Before adding a third-party library, check Nest's first-party packages (see `AGENTS.md`).
- The project is ESM: relative imports end in `.js`; use `import.meta.dirname`, not `__dirname`.

### III. Data Integrity with PostgreSQL & TypeORM

- PostgreSQL is the only system of record. **TypeORM is the only ORM and migration tool**
  (`@nestjs/typeorm`); Prisma and other ORMs MUST NOT be used.
- Every schema change ships as a TypeORM migration committed with the feature. `synchronize`
  MUST be `false` in every environment except a throwaway local database, and is never enabled
  by default; `migrationsRun` is controlled by configuration.
- Entities are PascalCase singular classes; tables and columns are snake_case; enums
  UPPER_SNAKE_CASE values; primary keys UUID. Entities carry `createdAt`/`updatedAt`, plus
  `deletedAt` where soft deletion is part of the domain.
- Invariants MUST be enforced in the database where possible (foreign keys, unique constraints,
  check constraints, exclusion constraints). Double-booking MUST be impossible at the database
  level (exclusion constraint on the listing's reserved range, or row locking inside a
  transaction), not only in code.
- Frequently filtered/sorted columns are indexed; each plan lists its indexes.
- Multi-step writes (booking + availability + payment intent; commission + ledger entry; payout)
  run in a single transaction, with pessimistic locks or unique constraints where concurrent
  requests could otherwise duplicate effects.
- Queries select only needed columns, avoid N+1 (explicit joins or batched loads), and paginate
  every collection.

### IV. Secure Authentication, Multi-Role & Permission-Based Authorization

- Authentication follows `api-conventions.md` §4: short-lived JWT access tokens (Bearer) and
  rotating, hashed refresh tokens with reuse detection, bound to a user session/device so
  sessions can be listed and revoked.
- Passwords are hashed with argon2id (or bcrypt); never logged or returned. Login attempts are
  rate-limited (`@nestjs/throttler`) and repeated failures are throttled per account.
- A user account MAY hold several platform roles at once (`CUSTOMER`, `PROVIDER`, `AFFILIATE`,
  `ADMIN`) and MAY be a member of several businesses with a business-scoped role
  (`BUSINESS_OWNER`, `BUSINESS_MANAGER`, `BUSINESS_STAFF`) and explicit permissions.
  Administrators act through named permissions (e.g. `users.suspend`), not a blanket bypass.
- Every endpoint MUST declare its required role/permission and deny by default. Ownership and
  business-membership checks (a provider may only modify their own listings; an employee only
  what their permissions allow) MUST be enforced in the service layer and covered by tests.
- Suspended users and suspended businesses MUST be rejected from restricted actions server-side.
- Subscription limits and features are read from the database (configurable plans), checked on
  the backend, and never hard-coded.
- Never trust the client for permissions, prices, availability, commissions, payment results,
  affiliate attribution, or subscription access.
- Secrets come from environment configuration (`@nestjs/config`, validated at startup), never
  from source control. CORS allows only configured origins; security headers are set.

### V. Validation & Consistent Errors

- Every input (body, params, query) is validated at the boundary with **class-validator /
  class-transformer DTOs** through a global `ValidationPipe` (`whitelist`,
  `forbidNonWhitelisted`, `transform`). Unvalidated input MUST NOT reach a service.
- Responses are explicit response DTOs/mappers; entities are never serialized directly, and
  sensitive fields (password hashes, token hashes, payout details) are never returned.
- All errors are returned as RFC 9457 Problem Details with a stable UPPER_SNAKE_CASE `code` and a
  `traceId`, via one global exception filter, as defined in `api-conventions.md` §6. Internal
  errors never leak stack traces or SQL.
- Error codes introduced by a feature are listed in that feature's contract.

### VI. Test Coverage of Behaviour

- Every changed behaviour is covered by focused Vitest tests: unit tests beside the code
  (`*.spec.ts`), e2e tests in `test/` for HTTP contract and auth/permission rules.
- Mandatory test areas: authorization (customers cannot reach admin functions; providers cannot
  modify others' listings; business employees limited to their permissions; suspended users
  blocked), refresh-token rotation, booking availability and overlap, server-side price
  calculation, payment state transitions and webhook verification, commission and affiliate
  calculations (no duplicates, no self-referrals).
- Tests use `vi.fn()` mocks; anything touching Principle III invariants runs against a real
  PostgreSQL test database, not mocked repositories.

### VII. Observability, Performance & Simplicity

- Logs are structured; errors and traces are reported through NestJS Observe (`ObserveModule`).
  Sensitive data (passwords, tokens, payment details) is never logged.
- Heavy or non-critical work (notifications, emails, analytics) runs asynchronously. Redis
  (caching, queues) is introduced only when a plan justifies it.
- Performance claims are measured (query plans, timings), not assumed.
- Start with the simplest design that satisfies the spec (YAGNI). Extra layers, services, or
  infrastructure MUST be justified in the plan's Complexity Tracking table. No placeholder or
  unfinished implementations are merged as complete.

### VIII. Financial Correctness & Auditability

- Money is never a floating-point value: stored as PostgreSQL `NUMERIC(14,2)` with an ISO 4217
  currency (default `PHP`), carried as a decimal string in the API, and computed with an integer
  minor-unit or decimal helper in `src/common/`.
- Prices, fees, deposits, commissions and refunds are calculated only on the backend.
- Every financial effect (payment, refund, platform commission, provider earning, payout,
  affiliate commission) writes an append-only ledger entry inside the same transaction.
- Payments are confirmed only by verified gateway webhooks (signature-checked, idempotent);
  raw card data is never stored or processed.
- Sensitive administrative and financial operations are written to the audit log (actor, action,
  target, before/after summary, timestamp).

## Domain & Technology Constraints

- **Stack**: Node.js, TypeScript (strict, no `any`), NestJS 12 (ESM), PostgreSQL 17, TypeORM
  (`@nestjs/typeorm`, `pg`), class-validator, class-transformer, `@nestjs/config`,
  `@nestjs/swagger`, `@nestjs/throttler`, Vitest, oxlint, Prettier.
- **Ports (local)**: API on `4000` (`PORT`), PostgreSQL on `3000` (`DATABASE_PORT`), frontend on
  `3001` (`FRONTEND_URL`, the only allowed CORS origin locally). All ports are configurable via
  environment variables. See `api-conventions.md` §0.
- **Routing**: global prefix `/api`, URI versioning `v1` → `/api/v1/...`; Swagger at `/api/docs`.
- **Domains in scope**: auth & sessions, users & roles/permissions, businesses (members,
  locations, verification, invitations), dynamic categories/subcategories/attributes, listings
  (images, pricing models: hourly/daily/weekly/monthly/custom, availability, policies),
  favorites, bookings (statuses `PENDING`, `CONFIRMED`, `REJECTED`, `CANCELLED`, `ONGOING`,
  `COMPLETED`, `DISPUTED`), payments, commissions, payouts, refunds, ledger, affiliates
  (referrals, clicks, campaigns, commissions, payouts), subscriptions (plans, features, limits),
  reviews & ratings, messages, notifications, reports, admin (audit log, settings).
- **Categories** are data managed by administrators, never hard-coded enums.
- **Payments**: provider adapter behind the `payments` module (GCash, Maya, cards, bank transfer
  as candidates); webhooks signature-verified (`@nestjs/webhooks`) and processed idempotently
  (`@nestjs/idempotency`). The concrete provider is chosen in the payments feature spec.
- **Affiliates**: attribution is decided server-side (referral code/cookie value validated by the
  API) with a documented first- or last-click policy and expiry; self-referrals rejected; one
  commission per eligible event enforced by a unique constraint.
- **Reviews**: only a customer with a completed booking may review that listing, once per booking.
- **Uploads**: type and size validated server-side; stored through a storage abstraction.

## Development Workflow & Quality Gates

- Every major feature follows the Spec Kit flow: `/speckit-specify` → `/speckit-clarify` →
  `/speckit-plan` → (`/speckit-checklist`) → `/speckit-tasks` → `/speckit-analyze` →
  `/speckit-implement`. Specs live in `specs/NNN-feature-name/`.
- A plan cannot pass its Constitution Check unless: the contract is defined (I), module
  boundaries are stated (II), entities, migrations, indexes and DB-level invariants are listed
  (III), roles/permissions per endpoint are listed (IV), DTOs and error codes are listed (V),
  test coverage for mandatory areas is planned (VI), and money/ledger/audit effects are stated
  (VIII) where applicable.
- Before a feature is complete: `npm run lint`, `npx tsc --noEmit`, `npm test`,
  `npm run test:e2e` and `npm run build` pass, migrations run cleanly on an empty database, and
  `../shared/contracts/openapi.yaml` is updated if the API changed.
- Each stage report lists work done, files changed, dependencies added, tests run, remaining
  tasks, and known limitations.
- Features that the frontend depends on are referenced by their backend spec number in the
  frontend spec (e.g. "depends on backend 003-bookings").

## Governance

- This constitution supersedes other backend practices. `AGENTS.md` / `CLAUDE.md` give runtime
  guidance and MUST NOT contradict it.
- Amendments are made with `/speckit-constitution`, documented in the Sync Impact Report, and
  versioned semantically (MAJOR: principle removed/redefined; MINOR: principle/section added or
  materially expanded; PATCH: clarifications).
- Changes to shared decisions (naming, auth, errors, roles, money) MUST be made in
  `../shared/contracts/api-conventions.md` first and reflected in both constitutions.
- Every plan review and code review verifies compliance; deviations require a Complexity
  Tracking justification.

**Version**: 2.0.0 | **Ratified**: 2026-11-27 | **Last Amended**: 2026-11-27
