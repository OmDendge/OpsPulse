# OpsPulse interview preparation

Use this as a map into the implementation, not as a script to memorize. Monitoring is simulated: checks never contact a service, URL, AWS or Kubernetes.

## 1. MERN architecture

- **What it does:** The React client talks to an Express/Node API, which reads and writes MongoDB through Mongoose.
- **Why it is used:** TypeScript and JSON are used across the stack; MongoDB stores independently queried resources while the incident timeline fits an embedded document.
- **How this project does it:** `client/src/` contains the SPA and Axios layer; `server/src/routes/` maps HTTP routes to controllers, services and models; `server/src/config/db.ts` manages MongoDB.
- **Source:** `client/src/App.tsx`, `client/src/services/api.ts`, `server/src/app.ts`, `server/src/routes/index.ts`, `server/src/services/`, `server/src/models/`.
- **Interview answer:** “OpsPulse is a TypeScript MERN monorepo. The React SPA calls a JSON Express API; controllers handle HTTP, services own business rules, Mongoose models persist domain data, and MongoDB stores the records.”
- **Follow-ups:** Why MongoDB instead of relational storage? Why separate controllers and services? Why embed the timeline?

## 2. React-to-Express communication

- **What it does:** UI actions call the API and render loading, success and error states.
- **Why it is used:** The client remains separate from server-side business rules and authorization.
- **How this project does it:** `client/src/services/api.ts` centralizes Axios methods, attaches the bearer token and converts API errors; Vite proxies `/api` to port 5000 locally. `useAsync` exposes data/loading/error/reload and ignores stale responses.
- **Source:** `client/src/services/api.ts`, `client/src/hooks/useAsync.ts`, `client/vite.config.ts`, `server/src/app.ts`.
- **Interview answer:** “Pages call named methods in one Axios service. In development Vite forwards `/api` to Express; the response data and errors then drive page state.”
- **Follow-ups:** How do you handle a timeout? How do you avoid stale results when route IDs change? What changes in production?

## 3. JWT authentication and password hashing

- **What it does:** Authenticates users without server-side session storage and stores passwords as hashes rather than plaintext.
- **Why it is used:** JWT bearer tokens are straightforward for this SPA/API; bcrypt protects credentials if stored data is exposed.
- **How this project does it:** Registration hashes with bcrypt cost 10 and always assigns `viewer`; login compares a bcrypt hash and returns a signed token with subject and expiry. `authenticate` verifies the token then reloads the account and role from MongoDB. `passwordHash` is `select: false` and removed from JSON.
- **Source:** `server/src/controllers/auth.controller.ts`, `server/src/middleware/auth.ts`, `server/src/models/User.ts`, `server/src/config/env.ts`, `client/src/context/AuthContext.tsx`.
- **Interview answer:** “Passwords are bcrypt-hashed. Login issues an expiring JWT; each protected request verifies it and reloads the user so account deletion or role changes take effect immediately.”
- **Follow-ups:** Why reload the user on each request? How are expired tokens surfaced? What is the trade-off of localStorage versus httpOnly cookies?

## 4. Role-based authorization

- **What it does:** Restricts routes and domain mutations by role.
- **Why it is used:** Frontend hiding is only presentation; the API must enforce permissions against direct requests.
- **How this project does it:** `requireRole` gates admin-only and admin/engineer routes. `assertCanModify` adds incident ownership/assignment rules in the service. A viewer can read incidents but cannot create or change them. User role changes are admin-only, and admins cannot change their own role.
- **Source:** `server/src/routes/index.ts`, `server/src/middleware/auth.ts`, `server/src/services/incident.service.ts`, `server/src/controllers/user.controller.ts`, `client/src/context/AuthContext.tsx`.
- **Interview answer:** “The UI uses role capabilities to hide controls, but the backend is authoritative: route middleware checks broad roles and incident services enforce assignment-specific rules.”
- **Follow-ups:** What stops a viewer from calling the API directly? What happens if an admin's role is changed while their token is still valid?

## 5. Mongoose models and indexes

- **What it does:** Defines document shape, validation, references and database constraints.
- **Why it is used:** Schema validation catches malformed records, while indexes protect common lookups and enforce uniqueness.
- **How this project does it:** Users, services, incidents, alerts, checks and audit logs are separate models connected by ObjectId references. Incident timeline entries are embedded. A pre-validation hook derives `isActive` from status. A partial unique index on `service` where `isActive` is true enforces at most one active incident per service.
- **Source:** `server/src/models/Incident.ts`, `server/src/models/Service.ts`, `server/src/models/User.ts`, `server/src/models/Alert.ts`, `server/src/models/ServiceCheck.ts`.
- **Interview answer:** “The active-incident rule is enforced in MongoDB, not only in application code. The partial unique index permits historical resolved incidents while preventing two active incidents for one service.”
- **Follow-ups:** Why use a partial unique index? How is `isActive` synchronized? Which queries benefit from indexes?

## 6. Simulated check, alerts and incident deduplication

- **What it does:** Records a check, updates service health, emits an alert for degraded/down results and creates or updates an incident.
- **Why it is used:** It demonstrates an incident response workflow without implying that real monitoring has been implemented.
- **How this project does it:** `simulateCheck` chooses an engineer-supplied result or a random one. Degraded maps to SEV-2 and down to SEV-1. The check and dependent writes run in `runInTransaction` where transactions are supported. A current active incident receives a timeline event and linked alert; severity escalates when warranted. If concurrent calls both see no active incident, the partial unique index rejects one insert and `runSimulatedCheck` retries once.
- **Source:** `server/src/services/check.service.ts`, `server/src/utils/transaction.ts`, `server/src/models/Incident.ts`, `server/src/config/constants.ts`, `server/src/tests/monitoring.test.ts`.
- **Interview answer:** “A health check is explicitly simulated. The database index is the final deduplication guarantee; the losing request retries and attaches its alert to the winning incident.”
- **Follow-ups:** What is covered by the concurrency test? How does the standalone MongoDB fallback differ? What would be required before adding real probes?

## 7. Incident lifecycle, notes and resolution

- **What it does:** Supports incident creation, assignment, investigation, notes, resolution, closure and reopening from resolved.
- **Why it is used:** An explicit lifecycle and written resolution preserve ownership and history.
- **How this project does it:** `STATUS_TRANSITIONS` defines allowed transitions. The service validates them, requires a resolution summary, appends timeline events and records audits. Closing makes incidents read-only. Adding a note checks the same incident permission rule.
- **Source:** `server/src/config/constants.ts`, `server/src/services/incident.service.ts`, `server/src/controllers/incident.controller.ts`, `client/src/pages/IncidentDetail.tsx`, `server/src/tests/incidents.test.ts`.
- **Interview answer:** “Lifecycle rules live on the server. Each valid update appends history; resolution requires a summary, and only explicit resolution—not a healthy simulated check—closes the response loop.”
- **Follow-ups:** Why keep the timeline embedded? How does the backend prevent viewers from adding notes? What happens to alerts after resolution?

## 8. Validation, errors and HTTP responses

- **What it does:** Rejects invalid input and presents consistent errors without exposing internal exceptions.
- **Why it is used:** Validation at the request boundary prevents malformed data reaching business logic; centralized handling keeps responses consistent.
- **How this project does it:** Zod validates request bodies, query strings and route params; Mongoose provides another validation layer. `asyncHandler` forwards promise failures to `errorHandler`, which maps known errors to status/code/message and returns a generic 500 for unknown errors while logging server-side.
- **Source:** `server/src/validators/schemas.ts`, `server/src/middleware/validate.ts`, `server/src/utils/asyncHandler.ts`, `server/src/middleware/errorHandler.ts`, `server/src/utils/AppError.ts`.
- **Interview answer:** “Routes parse input with shared Zod schemas before calling controllers. Async failures flow to one error handler that maps known validation/domain errors and does not send stack traces to clients.”
- **Follow-ups:** Why validate both in Zod and Mongoose? Which status code is used for an invalid transition? What information is logged on a 500?

## 9. Dashboard, reports and audit records

- **What it does:** Summarizes persisted service, incident and check data for operators and administrators.
- **Why it is used:** It makes activity and response outcomes visible without treating simulated checks as measured uptime.
- **How this project does it:** MongoDB aggregations calculate totals, trends, resolution times and per-service simulated pass rate. Audit events record important mutations; only admins can read the audit endpoint, and the model rejects update/delete operations.
- **Source:** `server/src/services/dashboard.service.ts`, `server/src/services/audit.service.ts`, `server/src/models/AuditLog.ts`, `server/src/controllers/misc.controller.ts`, `server/src/routes/index.ts`.
- **Interview answer:** “Reports aggregate only stored records. The simulated pass rate is the fraction of simulated checks marked healthy, not uptime. The audit feed is append-only by application policy and model hooks.”
- **Follow-ups:** How are UTC trend buckets calculated? What is the limitation of keeping audit metadata as Mixed? What protects audit logs from deletion?

## 10. Testing strategy and current limitations

- **What it does:** Exercises HTTP behavior and database-backed domain flows in isolation.
- **Why it is used:** API-level tests verify routes, middleware, services and MongoDB behavior together.
- **How this project does it:** Vitest and Supertest use an in-memory single-node MongoDB replica set; helpers initialize model indexes and clear collections. Tests cover auth, services, incident lifecycle, simulated monitoring and dashboard aggregates. There are no frontend automated tests; deployment and Atlas connectivity have not been verified.
- **Source:** `server/src/tests/`, `server/src/tests/helpers.ts`, `server/vitest.config.ts`, `docs/TESTING.md`.
- **Interview answer:** “The backend suite tests API behavior against a disposable MongoDB replica set, so indexes and transactions are exercised without a real application database. The main test gap is frontend automation and deterministic orchestration of the exact duplicate-key race.”
- **Follow-ups:** Why use a replica set in tests? What does the concurrent test prove and not prove? What would you test in the UI first?

## 11. Code0 contribution and independent review

- **What it does:** Records selected Code0-assisted reviews and changes with their actual prompts, file effects and command outputs.
- **Why it is used:** AI assistance should be auditable and the developer should be able to explain and verify accepted changes.
- **How this project records it:** `docs/CODE0_USAGE.md` separates command results run in the Code0 session from independent developer verification. Only visible conversation work is claimed; inaccessible history is marked as an evidence gap.
- **Source:** `docs/CODE0_USAGE.md`, `README.md`.
- **Interview answer:** “I used Code0 for a focused viewer-authorization regression test, review of incident concurrency, an incident-detail validation improvement and a docs audit. I reviewed the diffs and recorded which checks ran in the tool; this record does not claim independent testing I cannot evidence.”
- **Follow-ups:** Which suggestion did you verify against source? What did you change after reviewing the output? How would you verify AI-generated code before merging?
