# OpsPulse

**Cloud Service Reliability & Intelligent Incident Management Platform**, a MERN (MongoDB, Express, React, Node) application with TypeScript throughout.

OpsPulse is a central console where engineering teams register application services, run **simulated** health checks, receive alerts, and manage incidents from first signal to written resolution, with a full audit trail and analytics.

> **Simulation notice.** The monitoring engine is simulated. A "health check" never contacts a service, AWS, Kubernetes or any URL. Results are chosen by an engineer or drawn at random. Dashboards and reports show records stored in this database only; nothing claims measured uptime. See [Known limitations](#known-limitations) and the extension point in `server/src/services/check.service.ts`.

## Problem statement
When a service degrades, engineers must identify what is affected, judge severity, assign an owner, investigate, and document the fix. Without one system for this, coordination and history get lost. OpsPulse provides that system: service registry, health-check workflow, automatic alert and incident creation, assignment, timeline, audit ledger and reports.

## Features
- **Auth & roles:** JWT login/registration, protected routes, admin / engineer / viewer permissions enforced on the backend. Public registration always creates a `viewer`.
- **Service registry:** create, edit, delete (with confirmation), search, filter by environment and health, owner assignment, check history.
- **Alert-to-incident automation:** a simulated check records a `ServiceCheck`, updates service health, and on degraded (SEV-2) or down (SEV-1) raises an alert and opens an incident. If an active incident exists, no duplicate is created: the alert links to it and the timeline gains an event (severity escalates if the new result is worse). A healthy check never closes an incident; resolution is an explicit engineer action.
- **Incident management:** validated lifecycle `OPEN, ACKNOWLEDGED, INVESTIGATING, RESOLVED, CLOSED` (reopen from RESOLVED allowed), assignment, severity changes, notes, required resolution summary, append-only timeline, search/filter/sort.
- **Signal feed, audit ledger (admin, append-only), reports** (severity/status counts, trends, mean time to resolve, simulated pass rate per service).
- **Design:** archival-bureau visual language (parchment, ink, petroleum, brass, oxblood), serif/sans/mono typography, light "archival" and dark "console" themes (persisted), Framer Motion transitions, skeleton loaders, empty/error states, responsive layout, reduced-motion support.

## Technology stack
| Layer | Tools |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router, Axios, Recharts, Lucide, Framer Motion, hand-written CSS with design tokens |
| Backend | Node.js, Express 4, TypeScript (strict), Mongoose 8, Zod, JWT, bcryptjs, Helmet, CORS, express-rate-limit |
| Database | MongoDB (local or Atlas) |
| Quality | Vitest, Supertest, mongodb-memory-server, ESLint, TypeScript strict mode |

## Architecture
```mermaid
flowchart LR
  subgraph Browser
    UI[React + Router] --> API[Axios service layer]
  end
  API -- "JSON / JWT bearer" --> MW
  subgraph Express
    MW[helmet, cors, rate limit, authenticate, requireRole, zod validate] --> C[Controllers]
    C --> S[Services: incident, check, dashboard, audit]
    S --> M[Mongoose models]
    C --> EH[Central error handler]
  end
  M --> DB[(MongoDB)]
```
Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure
```text
client/       React + TypeScript SPA, page components, API client and styles
server/       Express + TypeScript API, models, validation, business services and tests
docs/         API, architecture, testing, interview and Code0 records
screenshots/  Committed UI screenshots used in this README
docker-compose.yml  Optional local MongoDB
```

## Database architecture
```mermaid
erDiagram
  USER ||--o{ SERVICE : owns
  USER ||--o{ INCIDENT : "creates / assigned"
  SERVICE ||--o{ INCIDENT : affects
  SERVICE ||--o{ SERVICECHECK : "is checked by"
  SERVICE ||--o{ ALERT : raises
  INCIDENT ||--o{ ALERT : "linked from"
  USER ||--o{ AUDITLOG : performs
```
Collections: `users`, `services`, `incidents` (timeline embedded), `alerts`, `servicechecks`, `auditlogs`, `counters`. Notable indexes: unique `users.email`, unique `services(name, environment)`, unique `incidents.incidentNumber`, and a **partial unique index allowing only one active incident per service**.

## API
Full reference: [docs/API.md](docs/API.md). Base path `/api`; responses are `{ success, data, pagination? }` or `{ success:false, error:{ code, message, details? } }`.
JWT bearer authentication is required for protected endpoints. The API reloads each account and current role from MongoDB per request; route-level role middleware and service-level incident permission checks enforce access. Public registration creates viewers only.

## Quick start
See **[LOCAL_SETUP.md](LOCAL_SETUP.md)** for MongoDB Atlas/local setup. Short version:
```powershell
npm run install:all
Copy-Item .env.example server\.env
# Edit server/.env and set MONGODB_URI for your MongoDB instance.
npm run seed
npm run dev:server               # http://localhost:5000
npm run dev:client               # http://localhost:5173
```
The two `dev` commands run in separate terminals. Required setup is Node.js 20+ and a reachable MongoDB instance.

### Environment configuration
The server reads `NODE_ENV`, `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGINS`, and `SEED_PASSWORD`; see [`.env.example`](.env.example). `JWT_SECRET` must be a unique value of at least 32 characters in production, and production seeding requires a unique `SEED_PASSWORD` of at least 12 characters. The client uses `VITE_API_URL` only when the API is on another origin. `VITE_PROXY_TARGET` optionally changes Vite's local `/api` proxy target. Do not commit real `.env` files.

## Demo accounts (development only)
Created by `npm run seed`. Password (development default, **never used when NODE_ENV=production**; override with `SEED_PASSWORD`): `OpsPulse#Dev2026`

| Role | Email | Can |
|---|---|---|
| Admin | `admin@opspulse.local` | everything, incl. services, assignment, audit ledger |
| Engineer | `engineer@opspulse.local` | run checks, create/work incidents |
| Engineer | `engineer2@opspulse.local` | same, second engineer |
| Viewer | `viewer@opspulse.local` | read-only |

Seeded incidents, alerts and checks are marked **sample** in the UI and are not live monitoring output.

## Testing
```bash
npm test
npm run typecheck
npm run lint
npm run build
```
Backend tests run against an isolated in-memory MongoDB replica set. The current suite has 27 tests across five files; run the commands above to verify the current checkout. Coverage and environment notes are in [docs/TESTING.md](docs/TESTING.md).

## Screenshots
Captured from the running app in headless Firefox (seeded data, light theme unless noted). Replace or add your own after running it locally.

| | |
|---|---|
| ![Login](screenshots/01-login.png) | ![Dashboard](screenshots/02-dashboard.png) |
| ![Services](screenshots/03-services.png) | ![Simulated check](screenshots/04-service-check.png) |
| ![Signal feed](screenshots/05-signal-feed.png) | ![Incident detail](screenshots/06-incident-detail.png) |
| ![Reports](screenshots/07-reports.png) | ![Dark theme](screenshots/08-dark-theme.png) |
| ![Mobile](screenshots/09-mobile.png) | |

## Deployment
**MongoDB Atlas:** create an M0 cluster, a database user, allow the host's IP (Render's outbound IPs, or `0.0.0.0/0` for a demo), and use the `mongodb+srv://` string as `MONGODB_URI`.

**API on Render** (Web Service): root directory `server`; build `npm install && npm run build`; start `npm start`. Environment: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (32+ random chars), `CLIENT_ORIGINS=https://<your-vercel-app>.vercel.app`. Seed once from a shell with `SEED_PASSWORD` set (12+ chars): `npm run seed` (needs dev dependencies, so run it locally pointing `MONGODB_URI` at Atlas).

**Client on Vercel:** root directory `client`; framework Vite; build `npm run build`; output `dist`; env `VITE_API_URL=https://<your-render-service>.onrender.com`. Add a rewrite of all paths to `/index.html` (SPA routing), e.g. a `vercel.json` with `{"rewrites":[{"source":"/(.*)","destination":"/index.html"}]}`.

Deployment instructions were written but **not executed** by the author of this archive.

## Known limitations
- Monitoring is simulated; no real probes, scheduling or uptime measurement.
- No user-management screen (role changes: `PATCH /api/users/:id/role`, admin only).
- JWT is kept in `localStorage` (simple; vulnerable to XSS if one existed). httpOnly cookies would be stronger.
- No refresh tokens; sessions end after `JWT_EXPIRES_IN` (default 8 h).
- Services with incident history cannot be deleted (set them to maintenance instead).
- Trend days are bucketed in UTC.
- The UI was exercised only in headless Firefox (login, dashboard, services, a simulated check, signal feed, incident detail, reports, dark theme, mobile width). Other browsers were not tested. There are no frontend automated tests.
- Offline use: web fonts come from Google Fonts with system fallbacks.

## Future improvements
Real health probes behind an allow-list (HTTP/TCP) run by a scheduler; notification channels; on-call rotations; httpOnly cookie sessions with refresh; user-management UI; frontend tests and e2e tests; CSV export of reports.

## AI development experience
Code0 was used for targeted incident authorization testing, incident-concurrency analysis, incident-detail validation/accessibility improvements, and documentation review. The activity log records actual prompts, file changes and command evidence, and distinguishes Code0 verification from independent developer verification: [docs/CODE0_USAGE.md](docs/CODE0_USAGE.md). Project-specific technical interview notes: [docs/INTERVIEW_PREPARATION.md](docs/INTERVIEW_PREPARATION.md). Assessment evidence and remaining submission steps: [docs/FINAL_ASSESSMENT_REPORT.md](docs/FINAL_ASSESSMENT_REPORT.md).

## Code0 usage
See [docs/CODE0_USAGE.md](docs/CODE0_USAGE.md) for the evidenced activity history. Earlier work outside the conversation history available for this review is not independently corroborated.
