# Interview guide

Read the code behind each answer before you present it. Key files: `server/src/services/check.service.ts`, `incident.service.ts`, `models/Incident.ts`, `middleware/auth.ts`, `client/src/services/api.ts`.

## Explain the project in one minute
OpsPulse is a MERN incident-management console. Engineers register services, run simulated health checks, and a degraded or down result automatically creates an alert and an incident (unless one is already open). Engineers then acknowledge, investigate and resolve with a written summary. Everything is role-protected, validated, audited and shown on a dashboard.

## Concepts
- **Why MERN:** one language (TypeScript) end to end, JSON everywhere, flexible documents suit incident timelines, and it matches common job stacks.
- **Why references:** users, services and incidents are queried independently and shared, so they are separate collections linked by ObjectId and `populate`. The timeline is embedded because it is only read with its incident and only appended.
- **JWT:** on login the server signs `{sub: userId, role}` with a secret and an expiry. The client sends it as `Authorization: Bearer`. `authenticate` verifies the signature and expiry, then loads the user from the DB.
- **Middleware:** functions `(req,res,next)` run in order. Ours: security headers, CORS, JSON parsing, rate limit, authenticate, role check, validation, then the controller.
- **Incident lifecycle:** a map of allowed moves in `constants.ts`; the backend rejects others with 409. RESOLVED requires a summary.
- **Automation flow:** `POST /services/:id/check` runs `simulateCheck`, saves a check, updates service health; if degraded/down it creates an alert, then either attaches to the active incident or creates one (SEV-2 degraded, SEV-1 down). All in one transaction where supported.
- **Duplicate prevention:** code looks for an active incident, and a partial unique index guarantees it even with concurrent requests.
- **React to Express:** the Axios layer adds the token; Vite proxies `/api` in development; a 401 expiry triggers logout.
- **Validation:** Zod schemas on body, query and params; ObjectIds validated; Mongoose validators as a second layer.
- **Errors:** `AppError` plus an async wrapper send failures to one handler that returns a standard JSON shape and hides stack traces.
- **Security choices:** bcrypt hashes, JWT expiry, Helmet, CORS allow-list, auth rate limiting, no user-supplied URLs (SSRF), viewer-only self-registration, secrets from env, production refuses default JWT secret.
- **Testing:** Vitest + Supertest against an in-memory MongoDB replica set; currently 27 tests in five test files. See [TESTING.md](TESTING.md) and rerun the suite before quoting results.
- **Limitations:** simulated monitoring, token in localStorage, no user-management UI, no frontend tests.

## Questions and answers
1. **Why a partial unique index?** It limits uniqueness to active incidents (`isActive: true`), so many resolved incidents may exist per service but only one active one, even under race conditions.
2. **Why store `isActive` instead of querying status?** Partial index filters need simple expressions; a boolean kept in sync in a pre-validate hook is portable and simple.
3. **What happens on a healthy check with an open incident?** The check and service health update, a timeline note is added, but the incident stays open; only an engineer can resolve it.
4. **How is a race between two simultaneous down checks handled?** One insert wins the index; the other gets duplicate-key error 11000, retries once, finds the active incident and attaches to it. A test fires 4 parallel checks.
5. **What is a MongoDB transaction and why used?** A group of writes that all succeed or all roll back. Check + service + alert + incident + audit must stay consistent. It needs a replica set, so a fallback exists.
6. **What if transactions are unsupported?** `runInTransaction` catches the "not a replica set" error before anything is written and re-runs the writes without a session.
7. **Where is authorization enforced?** `requireRole` on routes and `assertCanModify` in the incident service. Hiding buttons in React is only usability.
8. **Why reload the user on every request?** So a deleted user or changed role takes effect immediately, not when the token expires.
9. **How are passwords stored?** bcrypt hash with salt; `passwordHash` is `select:false` and stripped from JSON.
10. **Why do login failures give the same message?** To avoid revealing which emails exist; a dummy hash comparison keeps timing similar.
11. **What stops mass assignment of roles?** Register ignores any `role` in the body (Zod strips unknown keys) and always saves `viewer`.
12. **How does pagination work?** `skip((page-1)*limit).limit(limit)` plus `countDocuments`; `limit` capped at 100 by Zod.
13. **How is regex search made safe?** User text is escaped with `escapeRegex` before building a `RegExp`, preventing regex injection/ReDoS patterns.
14. **How do you avoid losing incident history?** Timeline events are only pushed, never replaced; each status/severity/assignment change appends an event and an audit entry.
15. **Why is the audit log append-only?** No update/delete routes, and model hooks throw for update/delete operations.
16. **What is SSRF and how is it avoided?** Server-side request forgery: tricking the server to call internal URLs. Checks never take a URL or make any request.
17. **How would you add real monitoring?** Replace `simulateCheck` with a probe over registered, allow-listed endpoints, run it on a scheduler, keep the same alert/incident logic.
18. **How does the client handle expired sessions?** The Axios interceptor emits an event on 401 `TOKEN_EXPIRED`/`INVALID_TOKEN`; AuthContext clears the token and the protected route redirects to login.
19. **Why is the simulated pass rate not called uptime?** It counts simulated results, not real availability; claiming uptime would be misleading.
20. **What would you improve first?** httpOnly cookie auth, a user-management screen, frontend tests, and real probes.
