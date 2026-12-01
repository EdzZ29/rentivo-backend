# Feature Specification: Platform Foundation

**Feature Branch**: `001-platform-foundation`

**Created**: 2026-11-27

**Status**: Draft

**Input**: User description: "001-platform-foundation: Establish the backend platform foundation for the Rentivo API so every later feature (auth, marketplace, bookings, payments, affiliates, subscriptions, admin) builds on consistent infrastructure. Scope: environment configuration validated at startup (NODE_ENV, PORT=4000, DATABASE_HOST/PORT=3000/NAME/USER/PASSWORD, FRONTEND_URL, JWT settings declared for later use) with a committed .env.example and no real secrets; PostgreSQL connection via TypeORM on port 3000 with synchronize disabled, a migrations setup (generate/run/revert scripts) and connection pooling; global /api prefix with URI versioning so routes live under /api/v1; Swagger/OpenAPI docs at /api/docs; CORS restricted to configured frontend origin(s); global class-validator ValidationPipe (whitelist, reject unknown fields, transform) returning 422 with field errors; a single global exception filter producing RFC 9457 Problem Details with stable codes and a traceId on every response; request/trace id propagation; structured logging with sensitive-field redaction; security headers; default rate limiting returning 429 with Retry-After; liveness and readiness health endpoints (readiness checks the database); shared building blocks for later modules (base entity columns id UUID/createdAt/updatedAt/deletedAt, pagination query DTO and paginated response shape, money helper using NUMERIC(14,2)/decimal strings); replace the sample Hello World controller; folder layout src/common, src/config, src/database, src/modules. Out of scope: authentication, users, any business domain entities. Source requirements: ../sdd/master-spec.md sections 2, 3, 14, 15, 17, 18, 20 (Phase 1); shared contract ../shared/contracts/api-conventions.md."

## Overview

Rentivo's API will serve the web app, a future mobile app, and every later feature (accounts,
marketplace, bookings, payments, affiliates, subscriptions, administration). Before any of those
exist, the API needs one dependable base: it starts only when correctly configured, stores data
in the platform database with versioned schema changes, answers every request in the shapes
promised by the shared contract (`../shared/contracts/api-conventions.md`), documents itself,
protects itself from abuse and misuse, and reports its own health. This feature delivers that
base and no business functionality.

**Actors**

- **API consumer** — the Rentivo web app, the future mobile app, or a developer building them.
- **Operator** — whoever runs the API locally or in production (developers today, a hosting
  platform later).
- **Feature developer** — whoever builds the later Rentivo modules on top of this foundation.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Operator starts a correctly configured API connected to the database (Priority: P1)

An operator provides configuration (environment, API port, database location and credentials,
allowed frontend origin, token settings for later use) and starts the API. If anything required
is missing or invalid, the API refuses to start and says exactly which setting is wrong, without
printing secret values. When configuration is valid, the API connects to the platform database
on its configured port, applies no automatic schema changes, and starts listening on the
configured API port. Schema changes are made only through versioned migrations that an operator
can apply and roll back.

**Why this priority**: Nothing else in Rentivo can run without a correctly configured API and a
reliable database connection; misconfiguration discovered late (e.g. at the first booking) is
far more expensive than failing at startup.

**Independent Test**: Start the API with a valid configuration and confirm it listens on port
4000 and is connected to the database on port 3000; start it again with a missing database
password and confirm it exits with a message naming the missing setting; apply, then roll back,
a migration and confirm the schema history reflects both.

**Acceptance Scenarios**:

1. **Given** a complete, valid configuration and a reachable database, **When** the operator
   starts the API, **Then** it listens on the configured port (default 4000) and is connected to
   the database on the configured port (default 3000).
2. **Given** a required setting is missing or malformed (e.g. a non-numeric port), **When** the
   operator starts the API, **Then** startup fails with a message naming each invalid setting and
   no secret value is shown.
3. **Given** the configuration template committed to the repository, **When** a new developer
   copies it and fills in their own credentials, **Then** the API starts without editing any
   source code, and the template itself contains no real secrets.
4. **Given** pending migrations, **When** the operator runs the migration command, **Then** the
   pending migrations are applied in order and recorded; **When** the operator runs the revert
   command, **Then** the most recent migration is undone.
5. **Given** any environment, **When** the API starts, **Then** it never alters the database
   schema automatically from code definitions.

---

### User Story 2 - API consumer gets consistent, versioned, documented responses (Priority: P1)

An API consumer calls the API under a single versioned base path (`/api/v1`). Every error, of any
kind, comes back in one standard problem format with a stable machine-readable code and a trace
identifier. Invalid input is rejected with field-level details before any business logic runs,
and unknown fields are refused rather than silently accepted. Collections use one pagination
shape. A consumer can browse interactive documentation of every endpoint at `/api/docs`.

**Why this priority**: The web and mobile apps are built against these rules; if they are not
uniform from day one, every later feature invents its own shapes and clients become fragile.

**Independent Test**: Call an unknown route, a route with invalid input, and a route with an
unknown extra field; confirm each returns the standard problem format with the correct status
and code; open `/api/docs` and confirm it lists the foundation endpoints.

**Acceptance Scenarios**:

1. **Given** the API is running, **When** a consumer requests any endpoint, **Then** it is served
   under `/api/v1/...`, and paths outside the versioned base return the standard not-found
   problem.
2. **Given** a request whose input breaks a rule (wrong type, out of range, missing required
   field), **When** it is sent, **Then** the response is status 422 with code
   `VALIDATION_ERROR` and an `errors[]` entry per invalid field naming the field, a stable code,
   and a readable message.
3. **Given** a request containing a field the endpoint does not accept, **When** it is sent,
   **Then** it is rejected with 422 and that field is reported, rather than ignored.
4. **Given** an unexpected internal failure, **When** it occurs, **Then** the consumer receives
   status 500 with code `INTERNAL_ERROR` and a trace identifier, and no stack trace, query text,
   or internal detail appears in the response.
5. **Given** any response (success or error), **When** the consumer inspects it, **Then** it
   carries a trace identifier; if the consumer supplied its own request identifier, that value is
   reused.
6. **Given** a list endpoint, **When** a consumer passes `page` and `pageSize`, **Then** the
   response is `{ data, meta: { page, pageSize, totalItems, totalPages } }`, `pageSize` above 100
   is rejected with 422, and omitted values default to page 1, size 20.
7. **Given** the API is running in a non-production environment, **When** a consumer opens
   `/api/docs`, **Then** interactive documentation of all endpoints is shown, including the
   standard error responses.

---

### User Story 3 - Operator can check health and the API defends itself (Priority: P2)

An operator or hosting platform checks whether the API process is alive and whether it is ready
to serve traffic (which requires the database). Browsers on origins other than the configured
frontend cannot call the API, responses include standard security headers, and a client sending
too many requests is slowed with a clear "retry later" response. Logs are structured, correlate
with the trace identifier, and never contain passwords, tokens, or payment details.

**Why this priority**: Required before the API is exposed to real users or deployed, but the
other foundation stories can be built and verified first.

**Independent Test**: Call the liveness and readiness endpoints with the database up, then with
it stopped; send a burst of requests above the limit; send a cross-origin request from a
non-allowed origin; inspect logs for a request carrying a password field.

**Acceptance Scenarios**:

1. **Given** the API is running, **When** the liveness endpoint is called, **Then** it returns
   success without depending on the database.
2. **Given** the database is reachable, **When** the readiness endpoint is called, **Then** it
   returns success; **Given** the database is unreachable, **Then** it returns 503 in the
   standard problem format with code `SERVICE_UNAVAILABLE`.
3. **Given** a browser page served from an origin that is not configured, **When** it calls the
   API, **Then** the browser is not granted access; the configured frontend origin (default
   `http://localhost:3001`) is granted access, including credentialed requests.
4. **Given** a client exceeds the default request limit, **When** it sends another request,
   **Then** it receives 429 with code `RATE_LIMITED` and a `Retry-After` header.
5. **Given** any response, **When** headers are inspected, **Then** standard security headers are
   present (e.g. content-type sniffing disabled, framing denied, no server technology banner).
6. **Given** a request whose body or headers contain a password, token, authorization header, or
   cookie, **When** it is logged, **Then** those values appear redacted.

---

### User Story 4 - Feature developer builds new modules on shared building blocks (Priority: P3)

A developer starting a later feature (e.g. listings) finds an agreed project layout and ready
building blocks: standard identity and timestamp fields for stored records (including soft
deletion), the pagination request/response shapes, and a money helper that handles amounts as
exact two-decimal values in a currency (default PHP) without floating-point error. The sample
"Hello World" endpoint is gone.

**Why this priority**: Saves duplicated effort and enforces consistency, but delivers no
consumer-visible behaviour on its own.

**Independent Test**: Unit-test the money helper and pagination helper directly; create a
throwaway record type using the standard fields in a test and confirm identifiers and
timestamps are generated; confirm the sample endpoint no longer responds.

**Acceptance Scenarios**:

1. **Given** the money helper, **When** adding `"0.10"` and `"0.20"` PHP, **Then** the result is
   exactly `"0.30"` PHP; **When** combining amounts in different currencies, **Then** it refuses
   with an error; **When** given a value with more than two decimals or a non-numeric value,
   **Then** it refuses rather than rounding silently.
2. **Given** a percentage (e.g. a 12.5% commission) applied to an amount, **When** the helper
   computes it, **Then** the result is rounded to two decimals using one documented rounding rule
   (half-up) every time.
3. **Given** a stored record using the standard fields, **When** it is created, updated, and
   soft-deleted, **Then** it has a generated unique identifier, creation and update timestamps in
   UTC, and a deletion timestamp instead of being physically removed.
4. **Given** the foundation is complete, **When** `GET /api/v1` (the former sample route) is
   requested, **Then** the standard not-found problem is returned.

---

### Edge Cases

- The database is unreachable at startup: the API retries the connection for a bounded period
  (about 30 seconds by default, configurable) so a slightly slow database does not fail the
  start; if it is still unreachable, the API exits with a clear error and a non-zero status so
  the process supervisor restarts it. (Invalid *configuration* stops startup immediately.)
- The database drops while running: readiness turns to 503; requests needing the database fail
  with the standard 503 problem instead of hanging.
- A request body is not valid JSON: 400 with code `MALFORMED_REQUEST`.
- A request body exceeds the size limit: 413 with code `PAYLOAD_TOO_LARGE`.
- A method is not supported on an existing path: 404 (no route) in the standard format.
- A client sends a malicious or overly long request identifier: it is ignored and a new trace
  identifier is generated.
- `page` or `pageSize` is zero, negative, or non-numeric: 422 `VALIDATION_ERROR`.
- The API port or database port is set to a port already in use: startup fails with a clear
  message.
- Two operators run migrations at the same time: only one applies them; the other does not
  corrupt the history.
- Production environment with documentation disabled: `/api/docs` returns 404.

## Requirements *(mandatory)*

### Functional Requirements

**Configuration**

- **FR-001**: System MUST read all runtime settings from environment configuration: environment
  name, API port (default 4000), database host, port (default 3000), name, user and password,
  allowed frontend origin(s) (default `http://localhost:3001`), access/refresh token secrets and
  lifetimes (declared now, used by the authentication feature), rate-limit window and limit, and
  whether API documentation is enabled.
- **FR-002**: System MUST validate configuration at startup and refuse to start when a required
  setting is missing or invalid, naming every offending setting and never printing secret values.
- **FR-003**: In production, System MUST refuse to start with placeholder or too-short token
  secrets (fewer than 32 characters).
- **FR-004**: The repository MUST contain a configuration template listing every setting with
  safe example values and comments, and MUST NOT contain real credentials; real configuration
  files MUST be excluded from version control.

**Database**

- **FR-005**: System MUST connect to the platform relational database using the configured
  location and credentials, with a bounded connection pool whose size is configurable.
- **FR-006**: System MUST NOT modify the database schema automatically at startup in any
  environment; schema changes MUST be made only through versioned migrations.
- **FR-007**: Operators MUST be able to generate a migration from model changes, apply pending
  migrations, and revert the most recent migration, each with a single documented command.
- **FR-008**: System MUST include an initial migration that prepares the database for later
  features (e.g. enabling UUID generation) so that migrations run cleanly on an empty database.
- **FR-009**: System MUST provide a standard set of record fields for later features: generated
  UUID identifier, creation timestamp, update timestamp, and an optional soft-deletion timestamp,
  all stored in UTC.

**HTTP surface**

- **FR-010**: All endpoints MUST be served under `/api/v1`; the version segment MUST allow a
  future `/api/v2` to coexist.
- **FR-011**: The sample "Hello World" endpoint and its service MUST be removed.
- **FR-012**: System MUST publish interactive API documentation at `/api/docs` and a
  machine-readable document of the same content, enabled by default outside production and
  disabled in production unless explicitly enabled.
- **FR-013**: The documentation MUST describe the standard error format, pagination parameters,
  and the bearer-token security scheme defined in the shared contract.

**Validation and errors**

- **FR-014**: System MUST validate every request's body, path parameters, and query parameters
  against declared rules before business logic runs, converting values to declared types.
- **FR-015**: System MUST reject requests containing fields that are not declared for the
  endpoint.
- **FR-016**: Validation failures MUST return 422 with code `VALIDATION_ERROR` and one `errors[]`
  entry per failed rule, with `field` as the request's JSON path (e.g. `address.city`).
- **FR-017**: Every non-2xx response MUST use the shared Problem Details format
  (`type`, `title`, `status`, `detail`, `instance`, `code`, `traceId`, optional `errors`) with
  content type `application/problem+json`, as defined in `api-conventions.md` §6.
- **FR-018**: System MUST map framework and infrastructure failures to stable codes: 400
  `MALFORMED_REQUEST`, 404 `NOT_FOUND`, 413 `PAYLOAD_TOO_LARGE`, 422 `VALIDATION_ERROR`,
  429 `RATE_LIMITED`, 503 `SERVICE_UNAVAILABLE`, 500 `INTERNAL_ERROR`; and MUST let later
  features raise their own documented codes through the same format.
- **FR-019**: Responses for unexpected errors MUST NOT include stack traces, query text, or
  internal identifiers; full details MUST be logged server-side with the trace identifier.

**Tracing and logging**

- **FR-020**: Every request MUST be assigned a trace identifier, reusing a client-supplied
  request identifier only when it is well-formed (bounded length, safe characters); the
  identifier MUST be returned in a response header and in every error body.
- **FR-021**: System MUST write structured log entries (one per request at minimum: method,
  path, status, duration, trace identifier) and log unexpected errors with full details.
- **FR-022**: Logs MUST redact passwords, tokens, secrets, authorization headers, cookies, and
  payment details wherever they appear.

**Protection**

- **FR-023**: System MUST allow cross-origin browser access only from configured origins, with
  credentials permitted for those origins.
- **FR-024**: System MUST send standard security headers on every response and MUST NOT reveal
  the server technology.
- **FR-025**: System MUST apply a default per-client request rate limit (default 100 requests per
  60 seconds, configurable) to all endpoints, returning 429 `RATE_LIMITED` with `Retry-After`;
  later features MUST be able to set stricter limits per endpoint.
- **FR-026**: System MUST limit request body size (default 1 MB for JSON, configurable).

**Health**

- **FR-027**: System MUST expose a liveness endpoint that succeeds whenever the process can serve
  requests, independent of the database.
- **FR-028**: System MUST expose a readiness endpoint that succeeds only when the database is
  reachable, and otherwise returns 503 `SERVICE_UNAVAILABLE`; health endpoints MUST be exempt
  from rate limiting and MUST NOT reveal credentials or internal addresses.
- **FR-029**: System MUST shut down gracefully on termination signals, finishing in-flight
  requests and closing database connections.

**Shared building blocks**

- **FR-030**: System MUST provide reusable pagination input (`page` ≥ 1 default 1, `pageSize`
  1–100 default 20, optional `sort` as `field` or `-field`) and output
  (`{ data, meta: { page, pageSize, totalItems, totalPages } }`) shapes per `api-conventions.md`
  §7.
- **FR-031**: System MUST provide a money helper that represents amounts as exact two-decimal
  values with an ISO 4217 currency (default PHP), supports add, subtract, multiply by quantity,
  percentage with half-up rounding, comparison, and conversion to and from the API's decimal
  string format, refuses mixed currencies and malformed values, and never uses floating-point
  arithmetic.
- **FR-032**: Source code MUST follow the folder layout defined in the constitution
  (common, config, database, modules) so later features have a fixed place for their code.

### Key Entities

- **Configuration**: the validated set of runtime settings (environment, ports, database
  connection, allowed origins, token settings, rate limits, documentation toggle). Not stored in
  the database.
- **Migration record**: the database's own history of applied schema migrations (name, order,
  applied time), used to apply and revert changes safely.
- **Standard record fields**: identifier, created time, updated time, deleted time — inherited by
  every later stored entity; no business entities are created in this feature.
- **Problem Details**: the single error shape returned to all consumers.
- **Page**: the paginated collection shape (`data` + `meta`).
- **Money**: an amount (exact, two decimals) plus currency.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new developer can go from a fresh checkout to a running API connected to the
  local database in under 10 minutes by following the README and configuration template alone.
- **SC-002**: 100% of misconfiguration cases in the test suite (each required setting missing or
  invalid) stop startup with a message naming the setting, and 0 of them print a secret value.
- **SC-003**: 100% of error responses produced by the foundation's test suite (400, 404, 413,
  422, 429, 500, 503) match the shared problem format and carry a trace identifier.
- **SC-004**: All migrations apply on an empty database and the latest can be reverted and
  re-applied with no errors.
- **SC-005**: Readiness reflects a database outage within 10 seconds of it starting and recovery
  within 10 seconds of it ending, while liveness stays healthy throughout.
- **SC-006**: Health and documentation endpoints answer in under 200 ms at the 95th percentile on
  a local development machine.
- **SC-007**: Money helper tests cover at least 20 arithmetic cases (including 0.1 + 0.2,
  rounding at .005 boundaries, negative values, large values up to 12 integer digits) with 0
  precision errors.
- **SC-008**: A log review of the full test run finds 0 unredacted passwords, tokens, cookies, or
  authorization headers.
- **SC-009**: Lint, type check, unit tests, end-to-end tests, and build all pass.

## Assumptions

- PostgreSQL 17 is already installed locally and listening on port 3000 (verified on
  2026-11-27); creating the `rentivo` database and its credentials is an operator step documented
  in the README, not automated by the API.
- The existing monitoring integration (traces/errors reporting) stays in place; this feature adds
  local structured logging and correlation, not a new monitoring vendor.
- Default rate limit is 100 requests per 60 seconds per client; authentication endpoints will set
  stricter limits in the authentication feature.
- Clients are identified for rate limiting by network address; when the API runs behind a proxy,
  trusting the proxy's forwarded address is a configuration setting (off by default).
- A distributed cache (e.g. for shared rate-limit counters across several instances) is not
  needed for the single-instance foundation and is deferred until a plan justifies it.
- API documentation is public in development and off in production by default; whether to
  protect it in production is decided at deployment time.
- Token settings are validated now (presence, minimum strength in production) but tokens are not
  issued until the authentication feature.
- The `/api/v1` root itself has no content; consumers discover endpoints through the
  documentation.
- Health endpoint paths are `/api/v1/health/live` and `/api/v1/health/ready`.
- Out of scope: authentication, users, roles, any business entities, file uploads, background
  queues, email, and the frontend.
- `/speckit-clarify` was skipped for this feature on 2026-11-27 by decision of the project
  owner; the defaults recorded in this section were accepted as the answers.
- Health endpoints are declared public (no authentication) explicitly in code now, so the
  deny-by-default guard introduced with authentication keeps them reachable.
