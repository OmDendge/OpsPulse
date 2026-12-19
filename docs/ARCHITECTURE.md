# Architecture

## Overview
Monorepo: `client/` (React SPA) and `server/` (Express REST API) talking JSON over HTTP; MongoDB stores all data. In development Vite proxies `/api` to Express; in production the client calls `VITE_API_URL`.

## Server layers (`server/src`)
- `config/`: validated env (Zod), DB connection, shared constants (roles, severities, lifecycle map).
- `models/`: Mongoose schemas, validation, indexes.
- `validators/`: Zod schemas for body/query/params. `middleware/validate.ts` parses and coerces them.
- `middleware/`: `authenticate` (verify JWT, reload user), `requireRole`, central `errorHandler`.
- `routes/`: URL to middleware chain to controller.
- `controllers/`: thin HTTP adapters (read input, call service, shape response).
- `services/`: business rules: `incident.service` (permissions, lifecycle, assignment), `check.service` (simulated monitor and alert-to-incident automation), `dashboard.service` (aggregations), `audit.service`.
- `utils/`: `AppError`, `asyncHandler`, pagination, ObjectId validation, `runInTransaction`.

Request path: `helmet, cors, json, route, [rate limit], authenticate, requireRole, validate, controller, service, model`. Errors anywhere reach `errorHandler`, which maps them to the standard error shape and hides internals.

## Key decisions
- **References, not embedding,** for users/services/incidents/alerts (they are queried independently). **Timeline is embedded** in the incident: always read with it, append-only, bounded size.
- **One active incident per service** is enforced by the database: `Incident.isActive` (derived from status in a pre-validate hook) plus a partial unique index on `service` where `isActive` is true. Application checks give friendly errors; the index guards races. The check service retries once if it loses a race, then attaches to the winner.
- **Transactions where supported.** `runInTransaction` wraps multi-document writes (check + service + alert + incident + audit). On a standalone `mongod`, which cannot do transactions, it falls back to plain writes. Both paths were exercised (see TESTING.md).
- **Incident numbers** (`INC-0001`) come from an atomic `$inc` on a `counters` document.
- **Audit log is append-only:** no routes mutate it and the model rejects update/delete operations.
- **No SSRF surface:** health checks never accept a URL and never make network calls.
- **Auth:** bcrypt (cost 10) hashes; JWT with expiry; `authenticate` reloads the user each request so deleted users or changed roles apply immediately. Public registration yields viewers only.

## Simulation and extension point
`simulateCheck()` in `check.service.ts` returns `{ result, responseTime, message }`. To add real monitoring, replace it with a probe returning the same shape, restrict targets to registered, allow-listed endpoints, and run it from a scheduler/worker.

## Client (`client/src`)
`context/` (auth, theme, toast), `services/api.ts` (Axios, token header, 401 expiry event), `hooks/useAsync` (loading/error/reload, ignores stale responses), `layouts/`, `components/ui.tsx` (badges, skeletons, modal, tabs, pager, animated numbers), `pages/`. Role checks in the UI only hide controls; the server enforces them.
