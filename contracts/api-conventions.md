# Rentivo API Conventions (v2.2.0)

Binding for `rentivo-backend` and `rentivo-frontend`. Feature specs may add detail but MUST NOT
contradict this document. Changes follow the versioning rules in `README.md`.

## 0. Local ports

| Service                         | Port   | Notes                                              |
| ------------------------------- | ------ | -------------------------------------------------- |
| PostgreSQL database             | `3000` | Backend `DATABASE_PORT` (server configured for 3000) |
| `rentivo-frontend` (Next.js)    | `3001` | `npm run dev` / `npm start` (`-p 3001`)            |
| `rentivo-backend` (NestJS API)  | `4000` | `PORT=4000` in `.env`; API at `http://localhost:4000/api/v1` |

No two services may share a port; every port is configurable through environment variables. The frontend reads the API base URL from environment
configuration (`http://localhost:4000/api/v1` locally); CORS on the API allows only the frontend
origin (`http://localhost:3001` locally).

## 1. Transport and URLs

- Base path: `/api/v1` (global prefix `/api`, URI version `v1`). Swagger UI: `/api/docs`.
  JSON only (`application/json`; errors use `application/problem+json`).
- Resource paths: plural, kebab-case nouns — `/api/v1/rental-listings/{listingId}/bookings`.
- Actions that are not CRUD use a sub-resource verb: `POST /api/v1/bookings/{bookingId}/cancel`.
- HTTP methods: `GET` read, `POST` create/action, `PATCH` partial update, `PUT` full replace
  (rare), `DELETE` remove. `GET` never changes state.

## 2. Naming

| Item                       | Convention               | Example                          |
| -------------------------- | ------------------------ | -------------------------------- |
| JSON fields, query params  | camelCase                | `pricePerDay`, `?startDate=`     |
| Enum values                | UPPER_SNAKE_CASE         | `PENDING_PAYMENT`                |
| IDs                        | UUID v4 strings          | `"3f1c…"`                        |
| TypeORM entities           | PascalCase singular      | `Listing`, `BookingItem`         |
| Database tables / columns  | snake_case               | `listing_images`, `created_at`   |
| Error `code`               | UPPER_SNAKE_CASE         | `BOOKING_DATES_UNAVAILABLE`      |

The same domain term is used in the API, the database, and the UI code (e.g. always
"listing", never "item" in one place and "property" in another). New terms go into a feature's
spec glossary first.

## 3. Data formats

- Timestamps: ISO 8601 in UTC with `Z` (`2026-11-27T14:05:00Z`). Fields end in `At`.
- Calendar dates without time (rental days): `YYYY-MM-DD`, fields end in `Date`. Ranges are
  `startDate` inclusive, `endDate` exclusive.
- Money: a decimal **string** with exactly two fraction digits plus ISO 4217 currency —
  `{ "amount": "1250.00", "currency": "PHP" }`. Default currency is `PHP`. Stored as PostgreSQL
  `NUMERIC(14,2)`. No floats for money anywhere; all amounts are calculated by the backend.
- Absent values are omitted or `null`, never empty strings.

## 4. Authentication

- **Access token**: short-lived JWT (target 15 minutes), sent as `Authorization: Bearer <token>`.
  Claims: `sub` (user id), `typ` (`access`), `iat`, `exp`. No personal data and no roles: the API
  loads the user, roles, business memberships and permissions on every request, so a role change
  or suspension takes effect at once (`GET /auth/me` returns the current roles).
- **Refresh token**: long-lived (target 7–30 days), opaque, sent only in an `httpOnly`, `Secure`,
  `SameSite` cookie; stored hashed on the server; rotated on every use; reuse of a rotated token
  revokes the whole token family. Each refresh token belongs to a session (device), and users can
  list and revoke their sessions. The API returns the token in the body of `/auth/login`,
  `/auth/register` and `/auth/refresh`, and takes it in the body of `/auth/refresh` and
  `/auth/logout`. The web app's server keeps both tokens in its own `httpOnly`, `SameSite=Lax`
  cookies (`Secure` in production) and refreshes them in `proxy.ts`; mobile apps keep them in
  the platform's secure storage.
- Tokens are never stored in `localStorage`, `sessionStorage`, or any JS-readable place.
- `401` = not authenticated / token invalid or expired (client may try one refresh).
  `403` = authenticated but not allowed (client must not retry).

## 5. Roles and permissions

An account can hold **several platform roles at once** (e.g. a customer who is also a provider
and an affiliate). Platform roles:

| Role        | Meaning                                                                  |
| ----------- | ------------------------------------------------------------------------ |
| `CUSTOMER`  | Every registered user: browses, books, pays, reviews, favorites          |
| `PROVIDER`  | Individual rental owner: manages own listings, availability, bookings    |
| `AFFILIATE` | Approved affiliate: referral links, commissions, payout requests         |
| `ADMIN`     | Platform staff; what they can do is defined by permissions (below)       |

Business-scoped roles (per `BusinessMember`; a user may belong to several businesses):

| Role               | Meaning                                                          |
| ------------------ | ---------------------------------------------------------------- |
| `BUSINESS_OWNER`   | Full control of the business, members, subscription, payouts     |
| `BUSINESS_MANAGER` | Manages listings, bookings, locations as permitted               |
| `BUSINESS_STAFF`   | Limited operational access as permitted                          |

Permissions are dot-separated `resource.action` strings (`listings.update`,
`bookings.approve`, `users.suspend`, `affiliates.payouts.process`). Admin users and business
members are granted permissions explicitly; endpoints declare the permission they require.

Guests (unauthenticated) may only use public read endpoints.

Authorization is always enforced by the API. Ownership and membership checks (a provider can only
change their own listings; an employee only what their permissions allow) are part of every
relevant endpoint's contract. Suspended users or businesses receive `403` with code
`ACCOUNT_SUSPENDED` / `BUSINESS_SUSPENDED`. Subscription limits are enforced by the API
(`403` `SUBSCRIPTION_LIMIT_REACHED`). The frontend hides UI it cannot use but never treats
hiding as security.

## 6. Errors (RFC 9457 Problem Details)

Every non-2xx response has `Content-Type: application/problem+json` and this shape:

```json
{
  "type": "https://rentivo.app/problems/validation-error",
  "title": "Validation failed",
  "status": 422,
  "detail": "One or more fields are invalid.",
  "instance": "/api/v1/bookings",
  "code": "VALIDATION_ERROR",
  "traceId": "4bf92f3577b34da6",
  "errors": [{ "field": "startDate", "code": "DATE_IN_PAST", "message": "Start date is in the past." }]
}
```

- `code` is stable and machine-readable; the frontend switches on `code`, never on `title`/`detail`.
- `errors[]` is present only for field-level validation (`422`); `field` uses the request's JSON
  path (`address.city`).
- Status codes: `400` malformed, `401`, `403`, `404`, `409` conflict (e.g. double booking),
  `413` payload too large, `422` validation, `429` rate limited, `500` unexpected (no internal
  details leaked), `503` a dependency (e.g. the database) is unavailable.
- `type` is `https://rentivo.app/problems/<code in kebab-case>`; `instance` is the request path
  without the query string; `traceId` equals the `X-Request-Id` response header (present on
  every response; a well-formed client-supplied `X-Request-Id` is reused).

**Global codes** (feature 001; features add their own documented codes):

| Status | Code | When |
| --- | --- | --- |
| 400 | `MALFORMED_REQUEST` | Body is not valid JSON / cannot be parsed |
| 401 | `UNAUTHORIZED` | Not authenticated |
| 403 | `FORBIDDEN` | Authenticated but not allowed |
| 404 | `NOT_FOUND` | Unknown route or resource |
| 409 | `CONFLICT` | Generic state conflict (features use specific codes) |
| 413 | `PAYLOAD_TOO_LARGE` | Body above the limit (default 1 MB) |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Unsupported content encoding/charset |
| 422 | `VALIDATION_ERROR` | One or more fields invalid; see `errors[]` |
| 429 | `RATE_LIMITED` | Too many requests; see `Retry-After` |
| 500 | `INTERNAL_ERROR` | Unexpected error |
| 503 | `SERVICE_UNAVAILABLE` | Database unreachable, not ready, or shutting down |

**Field codes** (`errors[].code`): `REQUIRED`, `INVALID_TYPE`, `INVALID_FORMAT`, `OUT_OF_RANGE`,
`TOO_SHORT`, `TOO_LONG`, `UNKNOWN_FIELD` (fields not accepted by the endpoint are rejected, not
ignored), `INVALID_VALUE` (any other rule), `INVALID_COMBINATION` (the field conflicts with or
requires another one, e.g. `maxPrice` below `minPrice`, `radiusKm` without `lat`/`lng`, attribute
filters without `category`). A field may appear more than once when it breaks several rules.

## 7. Collections

- Pagination: `?page=1&pageSize=20` (max `pageSize` 100). Response:
  `{ "data": [...], "meta": { "page": 1, "pageSize": 20, "totalItems": 134, "totalPages": 7 } }`.
- Sorting: `?sort=pricePerDay` / `?sort=-createdAt` (minus = descending). Each endpoint lists its
  allowed sort values; others are a 422.
- Filtering: plain camelCase query params documented per endpoint.
- Category attribute filters use bracket keys (feature 002): `attr[transmission]=automatic`,
  `attr[bodyType]=sedan,suv` (any of), `attr[seats]=5..7` (range; either side optional),
  `attr[withDriver]=true`. Keys are the category's filterable attribute keys
  (`GET /categories`); they require `category`.
- Search responses may add `facets` next to `data` and `meta` (e.g. counts per category, price
  histogram); facets ignore their own filter.
- Single resources are returned unwrapped (no `data` envelope).
- Resources are addressed by UUID or, where they have one, by slug: `/listings/{idOrSlug}`.

## 7a. Images and media

- Public images are served by the API at `/media/{path}` and always returned as **absolute URLs**
  (built from the API's public base URL), so web and mobile clients use them as-is.
- Image objects are `{ "url", "alt", "width", "height" }`; `alt` is never empty.
- Media responses allow cross-origin embedding (`Cross-Origin-Resource-Policy: cross-origin`) and
  are cacheable; a missing file is a Problem Details 404.
- Public locations are approximate (rounded to ~110 m); exact addresses are never returned.

## 8. Validation

- The backend validates every input at the boundary with **class-validator / class-transformer
  DTOs** (global `ValidationPipe`: whitelist, reject unknown fields, transform). Its result is
  authoritative and is reported as `422` with `errors[]`.
- The frontend validates forms with **Zod** schemas that mirror the same rules, for UX only.
- Field rules (lengths, formats, ranges) are documented in `openapi.yaml` so both sides agree.

## 9. Cross-cutting

- Idempotency: `POST` endpoints that create bookings or payments accept an `Idempotency-Key` header.
- Rate limiting returns `429` with a `Retry-After` header.
- Every response carries a trace id (also echoed as `traceId` in errors) for support/debugging.
- API documentation is generated from the backend (OpenAPI) and must match `openapi.yaml`.
