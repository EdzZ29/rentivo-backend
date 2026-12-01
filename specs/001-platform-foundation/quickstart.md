# Quickstart & Validation: Platform Foundation (001)

Runnable checks proving the feature works. Shapes and codes: [contracts/openapi.yaml](contracts/openapi.yaml),
[data-model.md](data-model.md).

## Prerequisites

- Node ≥ 24.11 (verified with 26.13), npm.
- PostgreSQL 17 listening on **port 3000** (`postgresql.conf`: `port = 3000`, restart service).
- Two databases and a login (run once as the `postgres` superuser):

  ```sql
  CREATE ROLE rentivo LOGIN PASSWORD '<choose-one>';
  CREATE DATABASE rentivo OWNER rentivo;
  CREATE DATABASE rentivo_test OWNER rentivo;
  -- extensions are created by the InitPlatform migration; on PG 17 pgcrypto and btree_gist are
  -- "trusted", so the database owner can create them without superuser rights.
  ```

## Setup

```bash
cd rentivo-backend
npm install
cp .env.example .env            # fill DATABASE_PASSWORD, JWT secrets
cp .env.test.example .env.test  # points at rentivo_test
npm run migration:run           # applies InitPlatform
npm run start:dev               # http://localhost:4000
```

## Validation scenarios

| # | Story | Action | Expected |
| --- | --- | --- | --- |
| 1 | US1 | `npm run start:dev` with valid `.env` | Log line "listening on 4000"; `GET /api/v1/health/ready` → 200 `{status:'ok',checks:{database:'up'}}` |
| 2 | US1 | Remove `DATABASE_PASSWORD` from `.env`, start | Exits non-zero; stderr lists `DATABASE_PASSWORD`; no secret values printed |
| 3 | US1 | `NODE_ENV=production JWT_SECRET=change_me npm run start:prod` | Exits non-zero naming `JWT_SECRET` |
| 4 | US1 | `npm run migration:show`, `migration:revert`, `migration:run` | `InitPlatform` listed applied → reverted → applied again, no errors (SC-004) |
| 5 | US2 | `curl -i localhost:4000/api/v1/nope` | 404, `content-type: application/problem+json`, `code: NOT_FOUND`, `traceId` = `X-Request-Id` header |
| 6 | US2 | `curl -i localhost:4000/api/v1` (old sample route) | 404 `NOT_FOUND` |
| 7 | US2 | `curl -i -H 'X-Request-Id: abc-123' localhost:4000/api/v1/nope` | header and `traceId` are `abc-123` |
| 8 | US2 | Open `http://localhost:4000/api/docs` | Swagger UI lists health endpoints and Problem Details responses |
| 9 | US3 | Stop PostgreSQL service, `GET /api/v1/health/ready` | 503 `SERVICE_UNAVAILABLE` within 10 s; `/health/live` stays 200; start service → 200 within 10 s (SC-005) |
| 10 | US3 | `curl -i -H 'Origin: http://evil.test' localhost:4000/api/v1/health/live` | no `Access-Control-Allow-Origin`; with `Origin: http://localhost:3001` → allowed + `Access-Control-Allow-Credentials: true` |
| 11 | US3 | Inspect any response headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options`, no `X-Powered-By` |
| 12 | US3 | 101 quick requests to a non-health route | the 101st → 429 `RATE_LIMITED` with `Retry-After` |
| 13 | US2 | `curl -X POST -H 'content-type: application/json' -d '{bad' …` to any route | 400 `MALFORMED_REQUEST` (body parsing runs before routing) |

## Automated checks (all must pass — SC-009)

```bash
npm run lint
npx tsc --noEmit -p tsconfig.json
npm test                 # unit: money (≥20 cases), config, naming, problem mapping, pagination
npm run test:e2e         # real PostgreSQL rentivo_test: errors, validation, CORS, headers, health, base entity, redaction
npm run build
```

Validation-specific (422, unknown field, 413) e2e cases use a **test-only controller** registered
in the e2e testing module, because the foundation exposes no endpoint with a request body.
