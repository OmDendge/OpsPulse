# OpsPulse API

Base URL: `/api` (local: `http://localhost:5000/api`). JSON in, JSON out.

**Auth:** send `Authorization: Bearer <token>` on everything except `/health`, `/auth/register`, and `/auth/login`.
**Success:** `{ "success": true, "data": ..., "pagination": { page, limit, total, pages } }` (pagination on lists).
**Error:** `{ "success": false, "error": { "code", "message", "details"? } }`.
Common codes: `VALIDATION_ERROR`, `INVALID_ID`, `INVALID_SERVICE`, `INVALID_OWNER`, `INVALID_ASSIGNEE` (400); `UNAUTHENTICATED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS` (401); `FORBIDDEN` (403); `NOT_FOUND`, `ROUTE_NOT_FOUND` (404); `EMAIL_TAKEN`, `DUPLICATE`, `ACTIVE_INCIDENT_EXISTS`, `INVALID_TRANSITION`, `INCIDENT_CLOSED`, `SERVICE_IN_MAINTENANCE`, `SERVICE_HAS_INCIDENTS` (409); `RATE_LIMITED` (429); `PAYLOAD_TOO_LARGE` (413); `INTERNAL_ERROR` (500).
**Pagination query:** `page` (default 1), `limit` (default 20, max 100).
**Roles:** A = admin, E = engineer, V = viewer.

## Auth
| Method & path | Access | Body | Returns |
|---|---|---|---|
| POST `/auth/register` | public (rate limited) | `{ name, email, password(8-72) }` | 201 `{ token, user }`. Role is always `viewer` |
| POST `/auth/login` | public (rate limited) | `{ email, password }` | `{ token, user }`; 401 `INVALID_CREDENTIALS` |
| GET `/auth/me` | any | none | `{ user }` |

## Users
| Method & path | Access | Notes |
|---|---|---|
| GET `/users` | A, E | query `role`, `q`, pagination; password hashes are excluded |
| PATCH `/users/:id/role` | A | `{ role }`; admins cannot change their own role |

## Services
| Method & path | Access | Notes |
|---|---|---|
| GET `/services` | any | query `q`, `environment`, `healthStatus`, `owner`, pagination |
| POST `/services` | A | `{ name, description?, environment, owner?, healthStatus?, monitoringMode? }`; `(name, environment)` unique |
| GET `/services/:id` | any | `{ service, activeIncident, recentChecks }` |
| PATCH `/services/:id` | A | any subset of create fields |
| DELETE `/services/:id` | A | 409 `SERVICE_HAS_INCIDENTS` if incident history exists |
| POST `/services/:id/check` | A, E | body `{ result?: healthy\|degraded\|down }`, random if omitted. **Simulated; no network call.** 409 if in maintenance |
| GET `/services/:id/checks` | any | paginated check history |

Check response (201): `{ simulated, check, service, alert|null, incident|null, incidentCreated, duplicatePrevented }`.

## Incidents
| Method & path | Access | Notes |
|---|---|---|
| GET `/incidents` | any | query `q`, `severity`, `status`, `service`, `assignedTo`, `active`, `sort=newest\|oldest\|severity\|severity_desc`, pagination. Timeline omitted from list |
| POST `/incidents` | A, E | `{ title, description?, service, severity, assignedTo? }`; 409 if the service already has an active incident |
| GET `/incidents/:id` | any | `{ incident (with timeline), alerts, allowedTransitions }` |
| PATCH `/incidents/:id` | A, E* | any of `title, description, severity, status, assignedTo (id or null), resolutionSummary` |
| POST `/incidents/:id/updates` | A, E* | `{ message }` adds an investigation note; 409 when CLOSED |

\*Engineers may change incidents they created, are assigned to, or that are unassigned. Engineers may only assign to themselves; admins assign any engineer/admin. Viewers cannot be assignees.
**Lifecycle:** OPEN→ACKNOWLEDGED→INVESTIGATING→RESOLVED→CLOSED; RESOLVED→INVESTIGATING (reopen). Resolving requires a non-empty `resolutionSummary`. Any other move returns 409 `INVALID_TRANSITION` with the allowed list.

## Alerts
GET `/alerts` (any; query `severity`, `status=open|resolved`, `service`, pagination); GET `/alerts/:id` (any).

## Dashboard (any authenticated role)
- GET `/dashboard/summary`: totals, health/severity/status distributions, recent incidents, recent activity, services.
- GET `/dashboard/trends?days=14` (7-90): per-day opened/resolved, UTC.
- GET `/dashboard/reports`: severity/status counts, resolution times, per-service stats (`simulatedPassRate` is the share of simulated checks that were healthy, not uptime).

## Audit (admin only)
GET `/audit-logs`: query `action`, `resourceType`, `actor`, pagination. Entries: `actor, actorName, action, resourceType, resourceId, metadata, timestamp`. There is no write endpoint and the model blocks updates/deletes.

## Health
GET `/health` (full local path `/api/health`; no auth): returns `{ success, data: { status, database, time } }`. `status` is `ok` and HTTP status is 200 when MongoDB is connected; otherwise `status` is `degraded` and HTTP status is 503.
