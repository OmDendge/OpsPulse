# Testing

## Run
```bash
npm test
npm run typecheck
npm run lint
npm run build
```
The root scripts run the server tests and checks in both packages. Tests start an isolated in-memory MongoDB **replica set** (`mongodb-memory-server`) so transactions are exercised, create their own users/services, and do not use the configured development database. The first run downloads a MongoDB binary (several hundred MB depending on platform); if downloads are blocked, set `MONGOMS_SYSTEM_BINARY` to an installed MongoDB binary before running `npm test`.

## Recorded results (executed by the generator in its sandbox)
Environment: Node v22.23.5, MongoDB 8.0.40 `mongod` supplied through `MONGOMS_SYSTEM_BINARY`.
```
 ✓ src/tests/incidents.test.ts   (8 tests)
 ✓ src/tests/monitoring.test.ts  (8 tests)
 ✓ src/tests/services.test.ts    (5 tests)
 ✓ src/tests/auth.test.ts        (4 tests)
 ✓ src/tests/dashboard.test.ts   (2 tests)
 Test Files  5 passed (5)   Tests  27 passed (27)
```
These are previously recorded results from the generator's sandbox, not results from the current assessment-preparation run. Re-run the commands above on the current checkout before submission.

## Coverage map
| Requirement | Test file |
|---|---|
| Registration/login, invalid credentials, unauthorized, expired token | auth |
| Role restrictions, service creation/validation, invalid IDs, filters/pagination | services |
| Incident creation, invalid severity, transitions, assignment, timeline, filters | incidents |
| Simulated check, alert + incident creation, duplicate prevention, concurrent incident/link/check/timeline invariants, healthy-does-not-close, resolution restores health | monitoring |
| Dashboard statistics and empty database | dashboard |

## Manual checks also performed
Seed script run twice (second run created 0 new incidents). Built server (`node dist/server.js`) exercised with curl on a replica set and on a standalone mongod: login, 401/403 handling, down check creating SEV-1 incident, repeated down check preventing a duplicate, dashboard totals, admin-only audit access.

## Not covered
No frontend automated tests. The UI was driven by a script in headless Firefox only (login, dashboard, services, simulated down check, alerts, incident detail, reports, dark theme, mobile width); Chrome/Edge/Safari were not tested. Atlas connectivity, deployment to Render/Vercel and the rate limiter (disabled when `NODE_ENV=test`) were not tested. Concurrency coverage uses four parallel requests; timing does not force a deterministic insert race.
