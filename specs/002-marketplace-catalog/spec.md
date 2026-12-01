# Feature Specification: Marketplace Catalog

**Feature Branch**: `002-marketplace-catalog`

**Created**: 2026-11-27

**Status**: Draft

**Input**: User description: "002-marketplace-catalog: The public rental catalog that the Rentivo landing page, browse/search page and listing detail page read from (web and future mobile). Scope: (1) Categories managed as data, not hard-coded: categories with optional subcategories, ordering, icon key, active flag, and category-specific attribute definitions (key, label, type: single-select / multi-select / number / boolean / text, options, whether filterable, unit) — initial categories from master spec §5 (Cars and Vehicles, Motorcycles and Scooters, Houses and Apartments, Rooms and Boarding Houses, Commercial Properties, Gadgets and Electronics, Computers and Laptops, Cameras and Photography Equipment, Tools and Construction Equipment, Furniture and Appliances, Sports and Outdoor Equipment, Event Equipment, Party Supplies, Musical Instruments, Boats and Watercraft, Other Rental Products). (2) Listings with title, description, category/subcategory, attribute values, pricing per model (hourly, daily, weekly, monthly; NUMERIC money in PHP), deposit, additional fees, minimum/maximum rental duration, location (city, area, coordinates for map and distance), images (ordered, with alt text), rental policies, status (draft, pending review, published, archived), featured flag, units available, owner shown publicly as a provider profile (individual or business, display name, verified flag, member since). (3) Public read-only endpoints for guests (no login): list categories with attributes; search listings with keyword, category, subcategory, location/near (lat,lng,radius), price range for a chosen pricing unit, attribute filters, rating minimum, verified providers only, available-now flag, sort (relevance, distance, price asc/desc, rating, newest), page/pageSize pagination, plus facet data for the UI (counts per category, price histogram buckets for the selected unit); listing detail by id or slug; similar listings; featured/recommended and recently added listings for the landing page; popular locations; public provider profile with their published listings. Only published listings of active providers are visible. (4) Demo data seeded through a migration-safe seed command (not in production by default): realistic Philippine sample listings across categories with images. Out of scope: creating/editing listings by providers (provider dashboard feature), bookings and real availability calendars (bookings feature), reviews creation (ratings shown come from seeded aggregate fields until reviews feature), favorites, authentication. Design reference for what the UI needs: ../sdd/design-references/browse.md. Source requirements: ../sdd/master-spec.md §5, §8, §15, §16, §17."

## Overview

Rentivo's public pages — the landing page, browse/search, listing detail and provider profiles —
need a real catalog to read from, for the web app now and the mobile app later. This feature
delivers that catalog: categories that administrators will manage as data, listings with their
prices, locations, images and policies, public provider profiles, and the read-only search and
discovery the pages need. It is filled with realistic Philippine demo data so the pages work end to
end before providers can list their own items. Nothing in this feature requires signing in.

**Actors**

- **Guest / customer** — browses and searches rentals without an account (through the web or
  mobile app).
- **Frontend / mobile client** — renders the landing, browse and detail pages from this catalog.
- **Operator** — loads or removes demo data in non-production environments.
- **Future provider / administrator** — will create listings and manage categories in later
  features; this feature defines the data they will manage.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Browse categories and search listings (Priority: P1)

A guest opens Rentivo, picks a category or types a keyword, and sees matching rentals near them:
each with its main image, title, short spec line, price for the chosen rental unit, rating,
distance, provider verification, and badges. They narrow results with filters (price range for
hourly or daily rental, category-specific details such as body type or camera type, minimum
rating, verified providers only, available now), change the sort order, and page through results.
The current search can be shared as a link and reopened with the same results.

**Why this priority**: Discovery is the core of a rental marketplace; without it no other public
page has content.

**Independent Test**: With demo data loaded, request categories, then search with combinations of
keyword, category, price range, attribute filters and sort; verify counts, ordering, pagination and
that only published listings from active providers appear.

**Acceptance Scenarios**:

1. **Given** demo data is loaded, **When** a guest lists categories, **Then** all active categories
   are returned in display order with their subcategories and the attributes that can be used as
   filters (label, type, options, unit).
2. **Given** a guest searches with no filters, **When** results are returned, **Then** they are
   paginated (default 20 per page, at most 100), include the total count, and contain only
   published listings whose provider is active.
3. **Given** a guest chooses the "Cars and Vehicles" category, daily pricing, a price range of
   ₱1,500–₱3,000 per day and body type "Sedan", **When** they search, **Then** only listings matching
   all filters are returned, and each shows its daily price.
4. **Given** a guest provides their location, **When** they sort by distance, **Then** results are
   ordered nearest first and each shows its distance; listings outside the chosen radius are
   excluded.
5. **Given** a guest searches "honda", **When** results are returned with relevance sort, **Then**
   listings whose title matches rank above those matching only in the description.
6. **Given** any search, **When** results are returned, **Then** the response also includes
   result counts per category and a price distribution (histogram buckets) for the selected rental
   unit, both computed for the same filters (the price histogram ignores the price filter itself so
   the full range stays visible).
7. **Given** a guest uses a filter for an attribute the category does not have, an unknown sort, or
   an invalid price range (minimum above maximum), **When** they search, **Then** the request is
   rejected with a validation error naming the field.
8. **Given** a listing is archived or its provider is suspended, **When** anyone searches, **Then**
   it does not appear.

---

### User Story 2 - View a listing in detail (Priority: P1)

A guest opens a listing and sees everything needed to decide: all images with descriptions, title,
description, category, attribute values with their labels and units, every price (hourly, daily,
weekly, monthly as offered), deposit, additional fees, minimum and maximum rental duration,
location (area and city, approximate map position), rental policies, units available,
availability-now status, rating and review count, and the provider's public profile summary. Below
it they see similar listings.

**Why this priority**: The detail page is where a guest decides to book; it is the second core
public page.

**Independent Test**: Open a demo listing by its identifier and by its readable link name; verify
every field above is present and consistent with search results; open an archived listing and
confirm it is not found.

**Acceptance Scenarios**:

1. **Given** a published listing, **When** a guest opens it by identifier or by its readable
   link name (slug), **Then** the full detail is returned.
2. **Given** a draft, pending-review or archived listing, or one whose provider is inactive,
   **When** a guest opens it, **Then** the response is "not found" (its existence is not revealed).
3. **Given** a listing, **When** similar listings are requested, **Then** up to 8 published
   listings from the same category (preferring the same subcategory and a similar daily price) are
   returned, never including the listing itself.
4. **Given** a listing with precise coordinates, **When** it is shown publicly, **Then** the
   location is given at area level and the map position is approximate (rounded to about 100–200 m)
   so a home address is not disclosed.

---

### User Story 3 - Landing page discovery (Priority: P2)

The landing page shows featured rentals, recommended rentals, recently added rentals, popular
categories, popular rental locations, and verified providers — all from the catalog.

**Why this priority**: Needed for the landing page the project owner asked for first, but it reuses
the data from Stories 1 and 2.

**Independent Test**: Request each discovery collection with demo data; verify sizes, ordering
rules and visibility rules.

**Acceptance Scenarios**:

1. **Given** demo data, **When** featured listings are requested, **Then** published listings marked
   featured are returned (up to the requested limit, default 8, at most 24).
2. **Given** demo data, **When** recommended listings are requested, **Then** published, available
   listings with the best combination of rating and number of reviews are returned.
3. **Given** demo data, **When** recently added listings are requested, **Then** published listings
   are returned newest first.
4. **Given** demo data, **When** popular locations are requested, **Then** cities are returned with
   the number of published listings in each, most listings first.
5. **Given** demo data, **When** popular categories are requested, **Then** active categories are
   returned with their published-listing counts, most first.

---

### User Story 4 - Provider public profile (Priority: P2)

A guest opens a provider's (individual or business) public profile and sees their display name,
type, verification status, member-since date, location, response time, average rating across
listings, and their published listings with pagination.

**Why this priority**: Trust signal requested by the master spec (verified providers, business
profiles); depends on listings existing.

**Independent Test**: Open a demo provider profile; verify fields and that only that provider's
published listings appear; open a suspended provider and confirm "not found".

**Acceptance Scenarios**:

1. **Given** an active provider, **When** a guest opens the profile by identifier or slug,
   **Then** the public fields and paginated published listings are returned; no contact details,
   personal identifiers or payout data are exposed.
2. **Given** a suspended or inactive provider, **When** a guest opens the profile, **Then** the
   response is "not found".
3. **Given** demo data, **When** verified providers are requested for the landing page, **Then**
   only verified, active providers with at least one published listing are returned.

---

### User Story 5 - Load and reset demo data (Priority: P3)

An operator loads realistic demo data into a development or staging database with one command, and
can remove it again without touching non-demo records. The command refuses to run in production
unless explicitly forced.

**Why this priority**: Required to show real pages before providers can list items, but not
user-facing on its own.

**Independent Test**: Run the load command twice on an empty migrated database (second run changes
nothing), verify counts, run the reset command, verify demo records are gone; run with production
settings and verify refusal.

**Acceptance Scenarios**:

1. **Given** a migrated database, **When** the operator loads demo data, **Then** all 16 categories
   with subcategories and attribute definitions exist, plus at least 60 published demo listings
   across at least 12 categories and at least 4 Philippine cities, at least 12 providers (mix of
   individuals and businesses, verified and unverified), and every listing has at least one image.
2. **Given** demo data is already loaded, **When** the operator loads it again, **Then** no
   duplicates are created (the load is idempotent).
3. **Given** demo data is loaded, **When** the operator runs the reset command, **Then** only demo
   records are removed; categories stay (they are platform data, not demo data).
4. **Given** production settings, **When** the operator runs the load command without an explicit
   override, **Then** it refuses and changes nothing.

---

### Edge Cases

- A listing offers no price for the requested unit (e.g., hourly filter on a monthly-only room):
  it is excluded from that search and the histogram, but appears when the unit is "any".
- "Any" rental unit: listings are compared and shown by their daily price, falling back to hourly,
  weekly, then monthly — the unit shown is always returned with the price.
- Distance sort or radius filter without a location: rejected with a validation error naming the
  missing location field.
- A page beyond the last page returns an empty list with correct totals.
- Keyword with special characters or very long input (over 100 characters): treated as plain
  text, never as a query pattern; over-long input is rejected with a validation error.
- A category is deactivated: it disappears from category lists, and its listings disappear from
  search and detail.
- Multiple values for a multi-select attribute filter match listings having any of the chosen
  values; filters across different attributes must all match.
- Two listings share a title: their readable link names (slugs) are still unique.
- An image is missing alt text: a default description from the listing title is returned so
  clients always have alt text.
- A listing's provider is verified, but the listing itself is pending review: not visible.

## Requirements *(mandatory)*

### Functional Requirements

**Categories**

- **FR-001**: System MUST store categories as data with name, readable link name (slug), optional
  parent (one level of subcategories), display order, icon key, short description, and active flag.
- **FR-002**: System MUST store attribute definitions per category: key, label, type
  (single-select, multi-select, number, boolean, text), options for select types, optional unit,
  whether it can be used as a filter, whether it is shown on cards, and display order.
  Subcategories inherit their parent's attributes and may add their own.
- **FR-003**: System MUST provide the 16 initial categories from master spec §5 with sensible
  subcategories and attributes (e.g., vehicles: body type, transmission, fuel, seats, year; homes:
  property type, bedrooms, bathrooms, furnished, floor area; cameras: camera type, sensor, lens
  mount) as platform data that exists in every environment.
- **FR-004**: Guests MUST be able to list active categories (with subcategories and filterable
  attributes) without signing in.

**Listings and providers**

- **FR-005**: System MUST store listings with: title, slug (unique), description, category and
  optional subcategory, attribute values validated against the category's definitions, prices per
  unit (hour, day, week, month — each optional, at least one required), currency (PHP), deposit,
  additional fees (name and amount, optional per-unit or one-time), minimum and maximum rental
  duration, city, area, coordinates, ordered images with alt text, rental policies, status (draft,
  pending review, published, archived), featured flag, units available, available-now flag, rating
  average and review count (aggregates, until the reviews feature maintains them), and
  publication time.
- **FR-006**: All money amounts MUST be exact decimal values (never floating point) and returned in
  the shared money format `{ amount: "1800.00", currency: "PHP" }`.
- **FR-007**: System MUST store public provider profiles: type (individual or business), display
  name, slug, verified flag, status (active, suspended), member-since date, city, short bio,
  response-time label, and avatar. A profile will be linked to a user account or business by the
  authentication and business features; until then demo profiles have no account.
- **FR-008**: Only listings with status "published", in an active category, owned by an active
  provider MUST be visible in any public response; everything else is "not found".
- **FR-009**: Public responses MUST NOT expose provider contact details, personal identifiers,
  internal notes, exact coordinates, or non-public statuses.

**Search**

- **FR-010**: Guests MUST be able to search listings with: keyword; category; subcategory; city;
  near location (latitude, longitude) with radius (default 10 km, max 100 km); rental unit (any,
  hour, day, week, month); minimum and maximum price for that unit (whole pesos); attribute filters
  (multi-select: any of the values; boolean: equals; number: min/max); minimum rating; verified
  providers only; available now only.
- **FR-011**: Search MUST support sort by relevance (default with a keyword), distance (default
  with a location and no keyword), price ascending, price descending, rating, and newest (default
  otherwise), with a stable tie-breaker so pages never repeat or skip items.
- **FR-012**: Search MUST use the shared pagination format (page, pageSize ≤ 100, totals) and MUST
  validate every parameter, rejecting unknown parameters, unknown attribute keys for the chosen
  category, and inconsistent ranges with a 422 naming the field.
- **FR-013**: Each search result MUST include: id, slug, title, card subtitle (built from the
  attributes marked "shown on cards"), primary image, price for the selected unit with its unit,
  rating, review count, distance (when a location was given), city and area, provider summary
  (name, type, verified), badges (featured, last unit when one unit is left, available now), and
  approximate map position.
- **FR-014**: Search MUST return facets computed for the same filters: result count per category,
  and a price histogram (bucket boundaries and counts, about 20–30 buckets) for the selected unit
  that ignores the price filter itself; plus the overall minimum and maximum price for that unit.

**Detail and discovery**

- **FR-015**: Guests MUST be able to open a listing by id or slug and receive all public fields of
  FR-005, the provider summary, attribute values with labels and units, and all images.
- **FR-016**: Guests MUST be able to get up to 8 similar listings for a listing (same category,
  preferring same subcategory and closest daily price, excluding itself).
- **FR-017**: Guests MUST be able to get: featured listings, recommended listings (rating weighted
  by review count, available now), recently added listings (newest publication first), popular
  categories with counts, popular locations (cities with counts), and verified providers — each
  with a limit parameter (default 8, max 24).
- **FR-018**: Guests MUST be able to open a provider profile by id or slug with its public fields,
  average rating across its published listings, total published listings, and a paginated list of
  those listings.
- **FR-019**: Public coordinates MUST be approximated (rounded to about 100–200 m); exact
  coordinates are used only internally for distance.

**Demo data**

- **FR-020**: Operators MUST be able to load demo data with one command and remove it with
  another; loading is idempotent and removal only deletes records marked as demo.
- **FR-021**: The demo load MUST refuse to run in production unless explicitly forced with a
  dedicated override.
- **FR-022**: Demo data MUST meet the counts in Story 5 scenario 1, use realistic Philippine
  cities, areas, prices in PHP and providers, and include images served by the platform with alt
  text.

**Cross-cutting**

- **FR-023**: All endpoints are public (no sign-in) and declared as such; they follow the shared
  contract for errors, pagination, money and naming, and are documented in the API docs.
- **FR-024**: Search and detail MUST stay fast at catalog sizes far above the demo data (see
  SC-002), without loading all listings into memory.

### Key Entities

- **Category**: a rental category or subcategory (one level), with display order, icon key and
  active flag; owns attribute definitions.
- **Category attribute**: the definition of a category-specific field (key, label, type, options,
  unit, filterable, shown on cards, order).
- **Provider profile**: the public face of an individual owner or a business; verified flag and
  status; later linked to a user account or business.
- **Listing**: a rentable item or property owned by a provider profile, with category, attribute
  values, location, status, flags and aggregates.
- **Listing prices**: the listing's price per unit (hour, day, week, month), each optional, at least one set.
- **Listing fee**: an additional charge (name, amount, one-time or per unit).
- **Listing image**: an ordered image of a listing with alt text.
- **Listing policy**: an ordered rental policy line of a listing.
- **Demo marker**: indication on records created by the demo load so they can be removed safely.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With demo data loaded, a guest can find a specific demo listing from the landing page
  through category, one filter and the detail page in under 4 interactions.
- **SC-002**: With a catalog of 50,000 published listings, 95% of searches (any filter combination,
  including location and facets) and 95% of detail requests complete in under 300 ms on a local
  development machine.
- **SC-003**: 100% of public responses in the test suite contain no hidden listings (draft,
  pending, archived, inactive category or provider) and no exact coordinates or contact data.
- **SC-004**: Every filter, sort and pagination combination in the test suite returns results
  consistent with a straightforward reference calculation over the same data (correct membership,
  order and totals), with no item repeated or skipped across pages.
- **SC-005**: Loading demo data twice yields identical counts; resetting removes 100% of demo
  listings and providers and 0 non-demo records.
- **SC-006**: All money in responses is exact to the centavo and in the shared money format in 100%
  of tested responses.
- **SC-007**: The frontend can render the landing page, browse page (both web and mobile layouts in
  `sdd/design-references/browse.md`) and listing detail page using only this feature's data, with
  no client-side data invented.

## Assumptions

- Provider profiles are introduced here as public profiles without accounts; the authentication
  feature links individual profiles to users and the business feature links business profiles to
  businesses. Listing ownership is therefore by provider profile.
- Ratings and review counts are stored aggregates populated by demo data; the reviews feature will
  maintain them later.
- "Available now" is a stored flag (plus units available) until the bookings feature computes real
  availability; date-range availability search is out of scope.
- Demo images are illustration files shipped with the API and served from its public file path;
  real uploads come with the provider listing-management feature (file storage decided there).
- Distance is straight-line distance from the given location.
- Keyword search covers title, description, city, area and provider name; relevance favors title
  matches. Filipino-language stemming is out of scope.
- Currency is PHP for all listings in this feature; multi-currency is out of scope.
- Category management by administrators (create/edit/reorder) is a later admin feature; this
  feature only provides the data model and the initial categories.
- Rate limits from feature 001 apply to these public endpoints.
- Out of scope: creating/editing listings, bookings and calendars, reviews, favorites, messaging,
  authentication, admin moderation.
