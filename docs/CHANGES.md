# Change log: review and hardening pass

Verified with: `tsc` (client and server), `eslint` (both), production build, a no-database API smoke test, and a real-browser
(Chromium) walkthrough of the built client in light/dark and desktop/mobile using mocked API responses.
The server's Mongo-backed Vitest suite needs to download a MongoDB binary and could not run in the review sandbox:
**please run `npm test` locally.**

## Visibility and layout
| Problem | Fix |
|---|---|
| Placeholders looked like typed text (global `-webkit-text-fill-color` also applied to `::placeholder`) | Placeholder rule uses the muted colour |
| Dark theme: browser autofill gave light text on a pale background | `:-webkit-autofill` override |
| Keyboard focus ring almost invisible on the dark sidebar, top bar and auth panel | Light focus colour on dark surfaces |
| Dark theme: bar-chart tooltips rendered black text; legends were coloured per series | Shared `utils/charts.tsx` sets tooltip/legend colours from theme tokens |
| 7 stat cards left one orphan card on its own row | Two labelled groups (4 + 3); no orphans at any width |
| Tables clipped columns on phones | Tables become stacked cards under 720px (`table.responsive` + `data-label`) |
| Ragged filter bars on mobile | Two-column grid, full-width search |
| Mobile auth page lost all branding | Brand shown above the form |
| Light theme: menu icon dark-on-dark in the mobile top bar | Top bar buttons use the sidebar text colour |
| "Incidents by status" chart dropped labels | Horizontal bar chart (labels always fit) |
| Donut had no summary | Centre total |
| Sidebar footer cut off on short screens | Scrollable nav, `100dvh` |

## Bugs
- **Modal**: refocused on every parent re-render and focused the Close button instead of the first field; no focus trap or focus restore. Rewritten (focus first field, trap Tab, Escape, restore focus, scroll lock, `aria-labelledby`).
- **Sidebar stuck off-screen** after resizing from mobile to desktop (`x: -280` was never reset). Also: closed drawer is now `inert`, closes on Escape, and locks body scroll.
- **Route transitions** used `AnimatePresence` around `<Outlet/>`, which rendered the new route inside the exiting page (double mount / double fetch). Now a keyed fade-in.
- **Session lost on network error**: any `/auth/me` failure cleared the token. Now only a 401 does. Sign-out also syncs across tabs.
- **Double fetch on filter change** (stale page, then reset to 1). New `usePage` hook.
- `formatDuration` could print "1 h 60 min"; `timeAgo` could print "60 min ago".
- `errorMessage` reported every non-HTTP error as "Cannot reach the server".
- Trend charts spun forever when their request failed; now show an error with Retry.
- Detail pages showed the previous record while a new id loaded.
- Login ignored the query string of the page the user came from.
- Toast timers were never cleared.
- No error boundary: a render crash produced a blank screen.

## Improvements
- Routes are lazy-loaded: initial JS **867 KB -> 386 KB** (253 -> 128 KB gzip); charts load only on Dashboard/Reports.
- Accessibility: skip link, focus moves to the page on navigation, tablist arrow-key support, labelled charts, `<nav>` pager, per-page `document.title`, assertive error toasts.
- Password show/hide, system dark-mode preference (saved choice still wins; no light flash on load).

## Backend
- A disallowed CORS origin now returns **403 `CORS_ORIGIN_NOT_ALLOWED`** instead of a generic 500.
- `CLIENT_ORIGINS` entries are normalised (a trailing `/` never matched the browser `Origin` header and broke deployments).
- Closed incidents are enforced read-only by the API (409 `INCIDENT_CLOSED`), matching the UI.
- `/api/health` reports database state (503 when disconnected); general API rate limit added (300/min/IP, skipped in tests).
- Graceful shutdown on SIGINT/SIGTERM; unhandled rejections are logged.
