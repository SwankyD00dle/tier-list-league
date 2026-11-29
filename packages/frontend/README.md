# @tier-list-league/frontend

Next.js (App Router) + React + Tailwind CSS.

## Develop the full app

From the repository root:

```bash
nvm use
corepack enable pnpm
pnpm install
cp .env.example .env  # once
# Set JWT_SECRET in .env to a random value (e.g. openssl rand -hex 32).
pnpm run dev
```

Open http://localhost:3000. Next.js serves the frontend and proxies `/api/*` to the backend, so frontend code should use the typed `api` client. For a plain fetch or OAuth anchor, use `apiUrl(routes.users)` / `apiUrl(routes.discordAuth)` to retain the configured public prefix.

`BACKEND_URL` controls the internal proxy destination and defaults to `http://localhost:3001`. See the repository root [`.env.example`](../../.env.example). Dev, build, and start load the root `.env`; no package env file is needed. The frontend listens on port 3000 (override with `-- --port <port>`); `PORT` configures the backend.

## Scripts

- `dev` — start only the Next dev server.
- `build` / `start` — production build and serve.
- `typecheck` — type-check with TypeScript 7 (`tsc-native`).
- `test` — routing, API/session refresh, polling, shared controls, lobby, and round interaction tests.

## Notes

- Sign-in forms support email/password registration (display name, email, password) and sign-in. No email verification is required. Discord appears only when `/api/auth/methods` reports it enabled.
- The reusable `components/Modal.tsx` uses the native dialog element with Escape dismissal and focus restoration. No modal/auth UI packages are required.

- `/game` lists the session user's games. Game titles open `/game/[id]`, and creating a game navigates directly to its lobby.
- Admins manage members and game settings in the lobby, then start the first round with a participant host. Both rounds-per-player and points-target modes expose the guessing window in days. Game settings lock at start. Admins can change the host/deadline before host submission, including clearing an expired deadline.
- Open a round to read SS–F tiers, submit/replace a text guess, see pending players, or review past results. Only the recorded host can judge. Award titles and score deltas come from the backend, as do subsequent rounds, hosts, joint winners, and completion time. Finished games remain readable.
- Optional participant tier lists use the same item editor and are separate from text guesses. New participants may submit a list but must wait until the next guessing roster to guess.
- Game and open-round views refresh every 15 seconds and on focus. Each polling loop serializes requests, queues refreshes during a read, ignores obsolete responses, and preserves valid drafts. The backend processes deadlines; the client never advances phases. Reassignment clears the previous list and guess editor even when the round ID stays the same.
- The API client shares one refresh-token request across concurrent 401s and retries each original request at most once. Web Locks also serialize refresh-cookie rotation across tabs where supported. Network failures remain retryable; revoked sessions require sign-in. In-progress drafts survive background refresh and recoverable action failures, but unsaved drafts are not persisted across a full page reload.
- The existing API is sufficient for this loop. A composite game-state read could reduce polling requests and provide one transactional snapshot; current multi-request reads converge on the following refresh. There is no structured reassignment reason/history on round reads, so the UI shows the current host and explains the empty-round rule rather than inventing historical reasons.

- Styling uses Tailwind CSS v4 via `@tailwindcss/postcss`; global styles live in `app/globals.css`.
- Type-checking runs on TypeScript 7. Next's own toolchain still resolves `typescript` 5.9 (Next needs the TS compiler API, which the native TS 7 package does not expose until 7.1), so both are declared intentionally.

## Production behind an ingress prefix

Set `APP_PUBLIC_URL` to the **full externally reachable app URL**, for example
`https://example.com/ingress/my-app`, in the frontend environment for **both build and start**.
Next derives `basePath` (`/ingress/my-app`) and the client API prefix from this single value.
An origin with no pathname, or an unset variable for existing root-routed setups, produces
an empty base path. One trailing slash is accepted. Invalid URLs, credentials, queries,
fragments, noncanonical paths (dot segments, repeated slashes), and path segments outside
URL-unreserved characters (`A-Z a-z 0-9 - . _ ~`) fail configuration instead of losing the prefix.

```bash
APP_PUBLIC_URL=https://example.com/ingress/my-app pnpm --filter @tier-list-league/frontend run build
APP_PUBLIC_URL=https://example.com/ingress/my-app pnpm --filter @tier-list-league/frontend run start
```

- The ingress must forward the **entire pathname** to Next. Do not strip the prefix.
- Keep `BACKEND_URL` as the internal backend origin (default `http://localhost:3001`), without
  the public prefix. Next automatically prefixes rewrite sources: `/ingress/my-app/api/health`
  is forwarded internally to `/api/health`. It also prefixes Next static assets and `next/link`
  destinations, so keep `<Link href="/game">` unprefixed to avoid double-prefixing.
- Plain anchors and fetch do not get Next's prefix handling; use `apiUrl` with the existing
  unprefixed `routes`. Leave `NEXT_PUBLIC_API_BASE_URL` unset or empty for same-origin calls.
  An explicit nonempty value remains a complete API base override, not a frontend prefix.
- `NEXT_PUBLIC_BASE_PATH` is generated by Next configuration; do not configure it separately.
  `basePath` and browser URLs are baked into the bundle: **rebuild when APP_PUBLIC_URL's
  pathname changes**; changing only the runtime environment cannot relocate an existing build.
- Configure backend `FRONTEND_URL=https://example.com/ingress/my-app` and
  `DISCORD_REDIRECT_URI=https://example.com/ingress/my-app/api/auth/discord/callback`.
  Register that exact callback in Discord and enable secure cookies for HTTPS. The deployment
  tool supplies these backend values from the same full public URL. Callback success and
  cancellation preserve the prefix; authentication cookies with `Path=/` also cover it.

These local tests are not deployment verification: after manual merge, operations must deploy
clean current main, confirm real database/API/frontend/proxy readiness, and verify the exact
served SHA through the full external prefixed URL. A mocked rewrite is not real Discord login
or database-health evidence.

## Playable-loop validation (2026-11-28)

Built from main `b4a3abf` plus PR #36 head `ff80848` (the PR was still open at inspection).
No dependencies or database migrations were added. The only backend-facing contract change
makes tier-list reads share the submission item-string schema; route and schema tests cover it.

- `pnpm check`, `pnpm typecheck`, `git diff --check`: passed.
- `pnpm test`: 324 tests passed across shared schemas, backend routes, and frontend components.
- PostgreSQL integration suite: 18 tests passed against a temporary PostgreSQL 18 instance.
- Production frontend build: passed, including Next's TypeScript 5.9 check.
- Real Chrome UI, three isolated browser contexts, real HTTP API and PostgreSQL: registered
  three accounts, created a league, managed membership/settings, played all three hosted rounds,
  replaced a guess, judged each round, followed automatic host rotation, and finished with
  three joint winners. Reopened historical rounds and recovered submitted guesses after reload.
- Additional UI runs verified points-target completion; optional participant tier-list create/edit;
  late-added roster exclusion; polling without focus/manual refresh; network-failure draft recovery;
  expired awaiting-host deadline reset; empty-round reuse/reassignment; expiry with a submitted guess;
  rejection of a late guess; unassigned-host repair; and removed-member access failure.
  Deadline and unassigned-host fixtures used controlled SQL changes in the disposable database;
  phase transitions and all recovery actions went through the real backend/UI.
- Verified access-token refresh, concurrent refresh in two tabs sharing cookies, revoked-session
  sign-in, 390px mobile layouts without horizontal overflow, and dialog Escape/focus restoration.
  Browser runs reported no uncaught page errors. Honorable-mention titles/caps are covered by
  component tests and the backend integration suite; the browser games had three players.

[Desktop guessing](../../artifacts/remaining-ui/02-guess-desktop.png),
[host judging](../../artifacts/remaining-ui/03-judging.png),
[round results](../../artifacts/remaining-ui/04-round-results.png),
[joint winners](../../artifacts/remaining-ui/06-finished-game.png),
[mobile settings](../../artifacts/remaining-ui/09-settings-mobile.png), and
[mobile points winner](../../artifacts/remaining-ui/10-points-winner-mobile.png).

This verifies local Chrome behavior, not a deployed environment or other browser engines.
