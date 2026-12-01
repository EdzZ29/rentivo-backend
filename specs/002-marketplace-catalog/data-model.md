# Data Model: Marketplace Catalog (002)

All tables use the feature-001 conventions: UUID `id`, `created_at`/`updated_at` (timestamptz),
snake_case columns, plural table names, money `NUMERIC(14,2)` + `currency char(3)`. Created by
migrations `CreateCatalog` (schema) and `SeedCategories` (platform data).

## categories

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid PK | fixed UUIDs for the 16 initial categories |
| parent_id | uuid FK → categories.id NULL | one level only: a parent must itself be top-level. Fixed by the `SeedCategories` data; the future admin category service enforces it (this feature has no category writes) |
| slug | varchar(80) UNIQUE | `^[a-z0-9]+(-[a-z0-9]+)*$` |
| name | varchar(80) | 1–80 chars |
| description | varchar(240) NULL | |
| icon_key | varchar(40) | icon name the clients map to their icon set (e.g. `car`) |
| sort_order | int | default 0 |
| is_active | boolean | default true |

Indexes: `(parent_id, sort_order)`. Deleting a category with listings is not allowed (FK
`listings.category_id ON DELETE RESTRICT`).

## category_attributes

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid PK | |
| category_id | uuid FK → categories.id ON DELETE CASCADE | |
| key | varchar(40) | camelCase `^[a-z][a-zA-Z0-9]{0,39}$`; UNIQUE (category_id, key) |
| label | varchar(60) | |
| type | enum `attribute_type` | `SINGLE_SELECT`, `MULTI_SELECT`, `NUMBER`, `BOOLEAN`, `TEXT` |
| options | jsonb NULL | required for select types: `[{ "value": "sedan", "label": "Sedan" }]`, values unique, `^[a-z0-9-]{1,40}$` |
| unit | varchar(20) NULL | e.g. `seats`, `m²`, `cc` |
| is_filterable | boolean | default false; TEXT cannot be filterable |
| show_on_card | boolean | default false (builds the card subtitle) |
| sort_order | int | default 0 |

Subcategory attributes = parent's attributes + its own (keys must not collide).

## provider_profiles

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid PK | |
| slug | varchar(100) UNIQUE | |
| type | enum `provider_type` | `INDIVIDUAL`, `BUSINESS` |
| display_name | varchar(100) | |
| bio | varchar(500) NULL | |
| city | varchar(80) | |
| avatar_path | varchar(255) NULL | relative path under `/media` |
| is_verified | boolean | default false |
| status | enum `provider_status` | `ACTIVE`, `SUSPENDED`; default `ACTIVE` |
| member_since | date | |
| response_time_label | varchar(40) NULL | e.g. "within 1 hour" |
| is_demo | boolean | default false |
| search_vector | tsvector GENERATED STORED | from display_name (weight A) |

Indexes: GIN(search_vector); `(is_verified, status)`. Later features add `user_id` /
`business_id` (nullable, unique) to link accounts.

## listings

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid PK | |
| provider_id | uuid FK → provider_profiles.id ON DELETE RESTRICT | |
| category_id | uuid FK → categories.id ON DELETE RESTRICT | must be top-level |
| subcategory_id | uuid FK → categories.id NULL | must be a child of category_id — enforced by composite FK `(subcategory_id, category_id) → categories(id, parent_id)` (requires `UNIQUE (id, parent_id)` on categories) |
| slug | varchar(140) UNIQUE | not in reserved words (`featured`, `recommended`, `recent`, `search`) |
| title | varchar(120) | 3–120 chars |
| description | text | ≤ 5,000 chars |
| attributes | jsonb | validated against category attributes; default `{}` |
| price_hour / price_day / price_week / price_month | numeric(14,2) NULL | ≥ 0; CHECK at least one NOT NULL |
| currency | char(3) | default `PHP` |
| deposit_amount | numeric(14,2) NULL | ≥ 0 |
| min_duration_hours | int NULL | ≥ 1 |
| max_duration_hours | int NULL | ≥ min_duration_hours |
| city | varchar(80) | |
| area | varchar(80) | neighbourhood / barangay |
| latitude | numeric(9,6) | −90..90 (exact; never returned publicly) |
| longitude | numeric(9,6) | −180..180 |
| status | enum `listing_status` | `DRAFT`, `PENDING_REVIEW`, `PUBLISHED`, `ARCHIVED` |
| is_featured | boolean | default false |
| units_available | int | ≥ 0, default 1 |
| is_available_now | boolean | default true (until bookings compute it) |
| rating_avg | numeric(3,2) | 0–5, default 0 |
| review_count | int | ≥ 0, default 0 |
| published_at | timestamptz NULL | required when PUBLISHED |
| is_demo | boolean | default false |
| search_vector | tsvector GENERATED STORED | title A, area+city B, description C |
| deleted_at | timestamptz NULL | soft delete (SoftDeletableEntity) |

Indexes:
- partial `listings_public_idx` on `(category_id, published_at DESC)` WHERE `status='PUBLISHED' AND deleted_at IS NULL`
- GIN `search_vector`; GIN `attributes jsonb_path_ops`
- `(latitude, longitude)`; `provider_id`; `subcategory_id`; `city`
- partial per unit: `(price_day)`, `(price_hour)` WHERE published
- partial `(is_featured)` WHERE `is_featured AND status='PUBLISHED'`

State (this feature reads only; transitions belong to the provider/admin features):
`DRAFT → PENDING_REVIEW → PUBLISHED → ARCHIVED`; `PUBLISHED → ARCHIVED`; `ARCHIVED → DRAFT`.

## listing_fees

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid PK | |
| listing_id | uuid FK → listings.id ON DELETE CASCADE | |
| name | varchar(60) | e.g. "Delivery", "Cleaning" |
| amount | numeric(14,2) | ≥ 0 |
| charge_type | enum `fee_charge_type` | `ONE_TIME`, `PER_UNIT` (per rental unit) |
| sort_order | int | |

## listing_images

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid PK | |
| listing_id | uuid FK → listings.id ON DELETE CASCADE | |
| path | varchar(255) | relative to `/media` (e.g. `demo/cars/toyota-vios.webp`) |
| alt_text | varchar(200) NULL | fallback: listing title |
| width / height | int NULL | |
| position | int | 0 = primary; UNIQUE (listing_id, position) |

## listing_policies

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid PK | |
| listing_id | uuid FK → listings.id ON DELETE CASCADE | |
| text | varchar(300) | |
| position | int | UNIQUE (listing_id, position) |

## Derived values (not stored)

- **Display price** for unit `any`: first of day, hour, week, month that is set (with its unit).
- **Public coordinates**: `round(latitude, 3)`, `round(longitude, 3)`.
- **Distance**: haversine meters from the request location, rounded to 10 m.
- **Card subtitle**: values of attributes with `show_on_card`, in `sort_order`, joined by " · "
  with units (e.g. "2023 · Automatic · 5 seats").
- **Badges**: `FEATURED` (is_featured), `LAST_UNIT` (units_available = 1), `AVAILABLE_NOW`.
- **Provider rating**: review-weighted average of its published listings.

## Initial categories (migration `SeedCategories`)

Top-level (icon key): Cars and Vehicles (`car`), Motorcycles and Scooters (`scooter`), Houses and
Apartments (`home`), Rooms and Boarding Houses (`bed`), Commercial Properties (`building`), Gadgets
and Electronics (`device`), Computers and Laptops (`laptop`), Cameras and Photography Equipment
(`camera`), Tools and Construction Equipment (`tool`), Furniture and Appliances (`sofa`), Sports and
Outdoor Equipment (`sport`), Event Equipment (`speaker`), Party Supplies (`party`), Musical
Instruments (`music`), Boats and Watercraft (`boat`), Other Rental Products (`box`).

Examples of attributes (full list in the migration):
- Cars and Vehicles — subcategories Sedan, Hatchback, SUV, MPV, Pickup, Van; attributes `year`
  (NUMBER, card), `transmission` (SINGLE: automatic/manual, filter, card), `fuel` (SINGLE:
  gasoline/diesel/hybrid/electric, filter), `seats` (NUMBER, unit seats, filter, card),
  `withDriver` (BOOLEAN, filter).
- Motorcycles and Scooters — `engineCc` (NUMBER, unit cc, filter, card), `transmission`, `helmets`
  (NUMBER).
- Houses and Apartments / Rooms — `bedrooms`, `bathrooms` (NUMBER, filter, card), `floorArea`
  (NUMBER, m², card), `furnished` (SINGLE, filter), `amenities` (MULTI: wifi/aircon/parking/pool/
  kitchen, filter).
- Cameras — `cameraType` (SINGLE: mirrorless/dslr/drone/action/cinema, filter, card), `sensor`
  (TEXT, card).
- Others — a `condition` (SINGLE: new/like-new/good/fair, filter) plus 1–3 category-specific
  attributes.

## Demo data (not a migration; `npm run demo:seed`)

≥ 60 published listings (13 cars with the owner's photos, the rest with illustrations) across ≥ 12
categories and 6 cities, ≥ 12 provider profiles (individual and business, verified and not), all
`is_demo = true`, deterministic UUIDs. A few listings are intentionally `DRAFT`, `ARCHIVED` or owned
by a `SUSPENDED` provider so visibility rules are visible in development.
