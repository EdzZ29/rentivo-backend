# Rentivo Shared Contracts

Single source of truth for everything `rentivo-backend` (NestJS API) and `rentivo-frontend`
(Next.js app) must agree on. Both projects run their own Spec Kit (SDD) workflow; this folder is
the only place where they meet.

| File                 | Contents                                                                    |
| -------------------- | --------------------------------------------------------------------------- |
| `api-conventions.md` | URLs, naming, auth/tokens, roles, error format, pagination, dates, money    |
| `openapi.yaml`       | Machine-readable contract (OpenAPI 3.1). Endpoints are added per feature.   |

## Ownership and flow

1. **Backend owns the contract.** A backend feature's `/speckit-plan` produces
   `rentivo-backend/specs/NNN-feature/contracts/`. Once that plan is approved, the endpoints and
   schemas are merged into `shared/contracts/openapi.yaml` (same change set).
2. **Frontend consumes the contract.** A frontend feature's `/speckit-plan` MUST reference
   endpoints and schemas from `../shared/contracts/` and MUST NOT redefine them. If the frontend
   needs something that does not exist yet, it records a dependency on a backend feature instead
   of inventing an endpoint.
3. **Changes are versioned.** Breaking changes require a new API version path (`/api/v2`) or a
   documented deprecation window; additive changes bump `info.version` (minor).

## Referencing from each project

- From `rentivo-backend/` or `rentivo-frontend/`: `../shared/contracts/openapi.yaml`
- Both constitutions (`.specify/memory/constitution.md`) make this folder binding.

> If the two apps are ever split into separate repositories, move this folder into its own
> repository (or a published package) and update the path in both constitutions.
