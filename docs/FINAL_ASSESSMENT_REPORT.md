# Frigga Cloud technical assessment — evidence report

**Project:** OpsPulse  
**Review date:** 2026-12-19  
**Scope:** Current local checkout and conversation evidence available during this review. This is not a deployment certification or an external evaluator's score.

## Summary

OpsPulse is a substantial TypeScript MERN incident-management application with a layered Express API, React client, MongoDB persistence, role checks, validation, simulated-check automation, incident lifecycle and dashboard/report flows. The reviewed implementation includes important integrity controls such as a partial unique index for active incidents and regression coverage for viewer note authorization and concurrent alert/incident linkage.

The project is suitable for continued assessment preparation, but readiness is **partial**: monitoring is intentionally simulated, there are no frontend automated tests, independent developer verification is not evidenced in the available conversation, deployment has not been performed, and final GitHub submission still requires the developer to review, commit and push changes. No numeric score is assigned.

## Rubric review

| Category / weight | Required outcome | Actual implementation | Evidence | Remaining gaps | Status |
|---|---|---|---|---|---|
| Technical implementation — 25% | Working full-stack application with clear architecture and core features | React/TypeScript SPA; Express/TypeScript API; Mongoose persistence; service checks, alerts, incident workflow, dashboards, reports and audit routes | `client/src/`, `server/src/`, `docs/ARCHITECTURE.md`, `docs/API.md`; production build passed | Checks are simulated, not real cloud monitoring; no deployment verified | Partial |
| Code quality — 20% | Maintainable structure, validation, error handling, secure defaults and reliable domain rules | Separate routes/controllers/services/models; Zod validation; centralized errors; bcrypt/JWT; role checks; Mongoose indexes; transactions where supported | `server/src/routes/`, `server/src/services/`, `server/src/models/`, `server/src/middleware/`; current source review | Frontend test coverage absent; standalone MongoDB fallback is non-transactional; no broad automated security scan evidence | Partial |
| Problem solving — 15% | Correct handling of important failure/race/lifecycle cases | Incident lifecycle, explicit resolution summary, severity escalation, partial unique active-incident index and one retry on duplicate-key conflict | `server/src/services/check.service.ts`, `server/src/services/incident.service.ts`, `server/src/models/Incident.ts`, `server/src/tests/monitoring.test.ts` | The four-request test checks invariants but does not deterministically synchronize requests at the insert race; monitoring does not probe actual services | Partial |
| AI development tool usage — 15% | Responsible, transparent AI assistance with review and verification | Five evidence-backed Code0 activities are recorded, with prompts/requests, files and actual command results; claims are bounded to visible history | `docs/CODE0_USAGE.md` | No separate developer-run verification is evidenced in this conversation; activity before available history cannot be corroborated | Partial |
| Functionality and testing — 10% | Main workflows work and meaningful tests cover key behavior | Backend Vitest/Supertest tests cover auth, services, incidents, monitoring, dashboard; current run: 27 tests pass in 5 files | `server/src/tests/`; `npm test` passed; `npm run typecheck`, `npm run lint`, and `npm run build` also passed | No frontend tests or E2E suite; exercise in additional browser environments and by the developer before submission | Partial |
| GitHub and documentation — 10% | Public repository is organized, documented and safe to review | Public origin configured; package lockfiles, `.gitignore`, `.env.example`, screenshots and API/setup/architecture/testing docs present; README and docs corrected in local worktree | Git origin `https://github.com/OmDendge/OpsPulse.git`; `README.md`, `LOCAL_SETUP.md`, `docs/`, `screenshots/` | Worktree is modified and untracked `.code0/` exists; changes are not committed/pushed; only one initial commit was observed; history-wide secret scanning and GitHub rendering/review remain the developer's responsibility | Partial |
| Independent understanding — 5% | Developer can explain design choices, limitations and AI-assisted changes | Detailed project-specific interview preparation has been prepared with source paths, answers and follow-up questions | `docs/INTERVIEW_PREPARATION.md`, `docs/INTERVIEW_GUIDE.md` | Understanding cannot be established from documentation alone; developer must rehearse and explain the code independently | Partial |

## Verified achievements

- Git branch is `main`; `origin` points to `https://github.com/OmDendge/OpsPulse.git`. The observed `HEAD` and `origin/main` both point to initial commit `2238c87`.
- The worktree had prior pending changes in `client/src/pages/IncidentDetail.tsx`, `docs/CODE0_USAGE.md`, and `server/src/tests/incidents.test.ts`, plus untracked `.code0/` task metadata. These changes were preserved.
- The checked `.env` files are not tracked; `.env.example` and `client/.env.example` are tracked. `.gitignore` excludes `.env`, `.env.*` except examples, dependency directories, build outputs and common artifacts.
- Code review confirmed route/service authorization, bcrypt hashing, password hash exclusion from JSON, JWT user reload, request validation, CORS allow-list and generic client-facing 500 responses.
- `npm test` completed in this assessment session: 5 test files passed, 27 tests passed.
- `npm run typecheck` completed in this assessment session: server and client type checks passed.
- `npm run lint` completed in this assessment session: server and client ESLint passed.
- `npm run build` completed in this assessment session: server TypeScript build and client Vite production build passed.
- Deployment is explicitly not claimed as complete.

## Priorities before submission

1. Review the full final diff, including the already-existing user changes; preserve task metadata unless the developer decides otherwise.
2. Independently run tests and typecheck, inspect the screenshots/README on GitHub after push, and confirm no secret is present in any commit history. Rotate any real credential if one is ever found in history.
3. Rehearse the code paths in `docs/INTERVIEW_PREPARATION.md`; explain clearly that monitoring is simulated.
4. Commit and push only after explicit developer approval. No commit, push or deployment was performed during this work.

## Assessment checklist

- [x] Existing project and Git baseline reviewed; branch, remote, history and current worktree changes recorded.
- [x] Core backend, frontend, model, route, auth, validation and environment code reviewed.
- [x] Viewer cannot add an investigation note: regression test present.
- [x] Concurrent-check test asserts incident uniqueness, response flags, shared linkage, alert/check counts and timeline events.
- [x] README, local setup, API, test and interview documentation corrected against source and package scripts.
- [x] Code0 records bounded to actual conversation evidence; unknown independent verification is disclosed.
- [x] Interview preparation document added.
- [x] Final rubric report added without numeric score or deployment claim.
- [x] `npm test` passed (27 tests) and `npm run typecheck` passed in this session.
- [x] `npm run lint` passed for server and client.
- [x] `npm run build` passed for server and client.
- [ ] Developer independently reviews all diffs and verification results.
- [ ] Developer decides whether to commit and push; no Git history rewrite or push has been done.
- [ ] Deployment/Atlas configuration and public GitHub rendering are verified, if required for the assessment.
