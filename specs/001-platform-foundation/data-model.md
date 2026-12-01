# Data Model: Platform Foundation (001)

This feature creates **no business tables**. It defines the configuration model, the database
baseline, and the shared shapes every later feature reuses.

## 1. Configuration (`EnvironmentVariables`, not persisted)

Validated once at startup (research R6). Values are never logged; errors name keys only.

| Key | Type | Default | Rule |
| --- | --- | --- | --- |
| `NODE_ENV` | `development \| test \| production` | `development` | enum |
| `PORT` | int | `4000` | 1–65535 |
| `DATABASE_HOST` | string | — (required) | non-empty |
| `DATABASE_PORT` | int | `3000` | 1–65535 |
| `DATABASE_NAME` | string | — (required) | non-empty |
| `DATABASE_USER` | string | — (required) | non-empty |
| `DATABASE_PASSWORD` | string | — (required) | non-empty (secret) |
| `DATABASE_SSL` | boolean | `false` | `true`/`false` |
| `DATABASE_POOL_MAX` | int | `10` | 1–100 |
| `DATABASE_CONNECT_RETRIES` | int | `10` | 0–100 |
| `DATABASE_CONNECT_RETRY_DELAY_MS` | int | `3000` | 100–60000 |
| `FRONTEND_URL` | URL | `http://localhost:3001` | http(s) URL |
| `CORS_ORIGINS` | comma list of URLs | `FRONTEND_URL` | each http(s) URL, no `*` |
| `JWT_SECRET` | string | — (required) | secret; production: ≥ 32 chars, ≠ `change_me` |
| `JWT_REFRESH_SECRET` | string | — (required) | as above, and ≠ `JWT_SECRET` in production |
| `JWT_EXPIRES_IN` | duration string | `15m` | `^\d+[smhd]$` |
| `JWT_REFRESH_EXPIRES_IN` | duration string | `7d` | `^\d+[smhd]$` |
| `THROTTLE_TTL_MS` | int | `60000` | 1000–3600000 |
| `THROTTLE_LIMIT` | int | `100` | 1–100000 |
| `TRUST_PROXY` | `false \| true \| int \| string` | `false` | passed to Express `trust proxy` |
| `BODY_LIMIT` | size string | `1mb` | `^\d+(b\|kb\|mb)$` |
| `SWAGGER_ENABLED` | boolean | `true` (non-prod), `false` (prod) | — |
| `LOG_FORMAT` | `json \| pretty` | `json` (prod), `pretty` (dev) | enum |
| `LOG_LEVEL` | `debug \| log \| warn \| error` | `log` | enum |
| `SHUTDOWN_GRACE_MS` | int | `1000` | 0–30000 |
| `OBSERVE_APP_KEY` / `OBSERVE_APP_SECRET` | string | unset | optional (existing) |

Typed access goes through `AppConfig` (`config.database.port`, `config.cors.origins`, …).

## 2. Database baseline

- **Naming**: every entity declares its table as the snake_case **plural** explicitly
  (`@Entity('listing_images')` for `ListingImage`, contract §2). `SnakeNamingStrategy` (R3)
  converts everything else: columns (`createdAt` → `created_at`), relation keys (`owner` →
  `owner_id`), join tables (`<a>_<b>`), and the fallback table name when none is given.
- **Migration record**: TypeORM table `migrations` (`id`, `timestamp` bigint, `name`), managed
  only by the CLI.
- **Initial migration `InitPlatform`**: enables `pgcrypto` and `btree_gist`. No tables.

## 3. Standard record fields

```text
AppBaseEntity (abstract)
  id          uuid         PK, default gen_random_uuid()
  createdAt   timestamptz  NOT NULL, default now()        → created_at
  updatedAt   timestamptz  NOT NULL, default now(), auto  → updated_at

SoftDeletableEntity (abstract) extends AppBaseEntity
  deletedAt   timestamptz  NULL                            → deleted_at
```

Rules: soft-deleted rows are excluded by TypeORM's default `find*` scoping; features that need
uniqueness among live rows use **partial unique indexes** (`WHERE deleted_at IS NULL`) in their
migrations.

## 4. Money

```text
Money (immutable value object)
  minor      bigint   exact amount in centavos; |minor| < 10^14 (12 integer digits)
  currency   string   ISO 4217, ^[A-Z]{3}$, default PHP
```

| Operation | Rule |
| --- | --- |
| `Money.of(amount: string, currency = 'PHP')` | `amount` must match `^-?\d{1,12}(\.\d{1,2})?$`; more decimals or non-numeric → `InvalidMoneyError` |
| `add` / `subtract` / `compare` / `equals` | same currency or `CurrencyMismatchError` |
| `multiply(quantity)` | `quantity` safe integer |
| `percentage(rate: string)` | `rate` decimal string ≤ 4 decimals; result rounded half away from zero to 2 decimals |
| `toString()` | always 2 decimals, e.g. `'0.30'`, `'-12.50'` |
| `toJSON()` | `{ amount: '1250.00', currency: 'PHP' }` (contract `Money` schema) |
| overflow | result outside bounds → `MoneyOverflowError` |

Persistence: `@MoneyColumn()` = `numeric(14,2)` with a transformer (DB string ↔ normalised
decimal string). Currency is stored in a sibling `char(3)` column by each feature.

## 5. Problem Details (response shape)

| Field | Type | Notes |
| --- | --- | --- |
| `type` | URI | `https://rentivo.app/problems/<kebab-code>` |
| `title` | string | short, per status |
| `status` | int | HTTP status |
| `detail` | string? | human-readable; generic for 500 |
| `instance` | string | request path without query string |
| `code` | string | UPPER_SNAKE_CASE, stable |
| `traceId` | string | same as `X-Request-Id` header |
| `errors` | `FieldError[]`? | only for 422 |

`FieldError`: `{ field: string (JSON path), code: string, message: string }`.

Foundation error codes: `MALFORMED_REQUEST`, `NOT_FOUND`, `PAYLOAD_TOO_LARGE`,
`VALIDATION_ERROR`, `RATE_LIMITED`, `SERVICE_UNAVAILABLE`, `INTERNAL_ERROR`, plus status-derived
fallbacks `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `METHOD_NOT_ALLOWED`, `UNSUPPORTED_MEDIA_TYPE`.
Field-level codes: `REQUIRED`, `INVALID_TYPE`, `INVALID_FORMAT`, `OUT_OF_RANGE`, `TOO_SHORT`,
`TOO_LONG`, `UNKNOWN_FIELD`, `INVALID_VALUE`.

## 6. Pagination

```text
PaginationQuery: page int ≥1 (default 1), pageSize int 1–100 (default 20),
                 sort? string ^-?[a-zA-Z][a-zA-Z0-9]*$ (endpoint whitelists fields)
Page<T>:         { data: T[], meta: { page, pageSize, totalItems, totalPages } }
                 totalPages = ceil(totalItems / pageSize); 0 when totalItems = 0
```

A `page` beyond `totalPages` returns `data: []` with correct `meta` (not an error).
