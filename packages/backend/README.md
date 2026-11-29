# @tier-list-league/backend

Node HTTP API backed by PostgreSQL, with schema and migrations managed by Drizzle. Runs in Docker.

## Local development

Run the full app from the repository root:

```bash
nvm use
corepack enable pnpm
pnpm install
cp .env.example .env  # once, from the repository root
# Set JWT_SECRET in .env to a random value (e.g. openssl rand -hex 32).
pnpm run db:migrate
pnpm run dev
```

The frontend and API share http://localhost:3000. Next.js proxies `/api/*` to the backend's internal listener on port 3001.

To run only the backend:

```bash
cp .env.example .env  # once, from the repository root
# Set JWT_SECRET in .env or export it; missing or blank values stop startup.
pnpm --filter @tier-list-league/backend run dev
```

## Run the full app with Docker Compose

From the repository root:

```bash
cp .env.example .env  # once
# Fill in a random JWT_SECRET; Discord credentials are optional.
pnpm run compose up --build -d
```

Open http://localhost:3000. Compose starts PostgreSQL, runs migrations once,
waits for the backend's database health check, then starts the production frontend.
Only port 3000 is published; the frontend proxies `/api/*` to `backend:3001`.
The backend image includes the shared API-schema workspace. Migration tooling lives
in a separate Docker build target so the backend runtime omits development dependencies.

For a platform sandbox, install/start Docker first and bind the platform endpoint
to sandbox port 3000. Set `APP_PUBLIC_URL` to its full HTTPS URL **without a trailing
slash**, set `COOKIE_SECURE=true`, and, if using Discord, register
`<APP_PUBLIC_URL>/api/auth/discord/callback` before starting. Compose
uses the same public URL for the frontend build/start and backend OAuth configuration.
Rebuild when the public URL changes. Keep the root `.env` out of version control;
Docker builds exclude environment files. The frontend runtime image contains the standalone server and its traced dependencies.

```bash
pnpm run compose ps -a
pnpm run compose logs migrate backend frontend
curl http://localhost:3000/api/health
```

For a prefixed endpoint, include its prefix in the health-check URL. Database data
lives in a Docker volume on the sandbox disk; it is disposable when the sandbox is
deleted. `pnpm run compose down` retains the volume; adding
`--volumes` deletes it. Configure the sandbox lifetime explicitly for ongoing hosting.

For host-based `pnpm run dev`, start a separate local PostgreSQL instance exposing
localhost:5432; this deployment Compose intentionally keeps database ports internal.

## Migrations (Drizzle)

```bash
pnpm run db:generate
pnpm run db:migrate
```

`db:push` (dev-only sync) and `db:studio` are also available.

## Scripts

- `dev` / `start` — run the standalone backend on `PORT` (default 3001).
- `typecheck` — type-check with TypeScript 7 (`tsc-native`).
- `test` / `test:watch` — run route tests with Vitest.
- `db:generate` / `db:migrate` / `db:push` / `db:studio` — Drizzle Kit.

## Discord profile pictures

Discord signup and subsequent Discord logins save the user's current Discord CDN profile picture URL. Users without a custom Discord picture use the picture supplied by Discord for their account. Existing users receive their picture on their next Discord login. Email-only users have no profile picture.

The user and session APIs expose nullable `avatarUrl`; game cards and lobbies display it directly from Discord. No image upload or storage credentials are required.

## HTTP API

Routes are defined under `src/api/routes/` and registered in `src/api/routes/index.ts`.

| Method | Public path                | Description           |
| ------ | -------------------------- | --------------------- |
| GET    | `/api/health`              | Liveness + DB probe   |
| GET    | `/api/users`               | List users            |
| GET    | `/api/users/:id`           | Get a user by id      |
| GET    | `/api/games`               | List games            |
| POST   | `/api/games`               | Create a game         |
| GET    | `/api/games/:id`           | Get a game by id      |
| PATCH  | `/api/games/:id`           | Update a game         |
| POST   | `/api/games/:gameId/participants` | Add a participant |
| DELETE | `/api/games/:gameId/participants/:userId` | Remove a participant |
| POST   | `/api/games/:gameId/rounds` | Create the next round |
| POST   | `/api/games/:gameId/score` | Record round scores   |
| GET    | `/api/games/:gameId/score` | Get the scoreboard    |
| GET    | `/api/games/:gameId/score/:userId` | Get a player's score |
| GET    | `/api/rounds/:id`          | Get a round by id     |
| PATCH  | `/api/rounds/:id`          | Update an unfinalized round |
| GET    | `/api/rounds/:roundId/guesses` | Read guesses visible to the caller |
| POST   | `/api/rounds/:roundId/guesses` | Submit or replace a guess |
| POST   | `/api/rounds/:roundId/tier-lists` | Submit or update a tier list |
| GET    | `/api/tier-lists/:id`      | Get a tier list by id |
| POST   | `/api/tiered-entries`     | Create an entry owned by the signed-in user |
| PATCH  | `/api/tiered-entries/:id` | Update an entry's label or photo URL (creator only) |
| GET    | `/api/tiered-entries/search` | Search labels in owned or current-game entries |

Examples through the shared port:

```bash
curl --cookie "access_token=<token>" http://localhost:3000/api/users
```

### Scoring

Scoring is calculated only by the backend. A winner receives 3 points and each honorable mention receives 1 point; clients submit awards, never point values.

```text
POST /api/games/:gameId/score
GET  /api/games/:gameId/score
GET  /api/games/:gameId/score/:userId
```

The POST body identifies the round, its recorded host, the winning guess, and honorable-mention guesses with display titles:

```json
{
  "round": {
    "id": "<round-uuid>",
    "hostedBy": "<host-user-uuid>",
    "winningGuess": "<guess-uuid>",
    "honorableMentions": [
      {
        "guessId": "<guess-uuid>",
        "title": "Answer was completely on point"
      }
    ]
  }
}
```

Score reads are keyed by user ID. Each player has a running `total` and only rounds where they scored. A round contains its summed `score` and an `entries` array because one player can receive multiple awards in the same round. Identical award retries return the existing result without double-scoring or creating another round. Different awards after finalization return `409 ROUND_FINALIZED`; corrections can no longer change an already chosen next host or winner. Honorable mentions are capped at `max(0, floor(current player count / 5) - 1)`, so fewer than ten players permit none.

### Gameplay mutations

- Creating a game enrolls the authenticated creator and keeps their `activeGames` in sync; admin-only participant add/remove does the same.
- `POST /api/games/:gameId/rounds` assigns the next round number and links the round to the game; the host must be a participant.
- Rounds are finalized through `POST /api/games/:gameId/score`; a finalized round rejects further round updates, guesses, and tier lists with `409 ROUND_FINALIZED` (or `GAME_FINISHED` after game completion).
- Guess and tier-list submissions upsert: resubmitting replaces that user's previous entry (`201` on create, `200` on replace). One guess per user per round is DB-enforced.
- A tier-list submission from the round host becomes the round's canonical `tierList`; other participants land in `participantTierLists`.

### Tiered entry endpoints

All three endpoints require an authenticated session. POST accepts `{ "label": "Pizza", "photoUrl": null }` (`photoUrl` is optional); the server assigns the ID, creator, and timestamps. PATCH accepts a nonempty subset of `label` and `photoUrl`, with `null` clearing the photo. Only the creator can patch an undeleted entry; missing, deleted, and other users' entries return 404. Both writes return `{ "ok": true, "tieredEntry": { ... } }` with the full entry metadata. `lastUsedAt` is null until submission and is recorded in the tier-list submission transaction; ordinary entry creation and PATCH do not mark an entry as used. Current tier-list submissions create new entry rows from labels rather than referencing existing entry IDs.

Search uses `GET /api/tiered-entries/search?gameId=<uuid>&q=pizza`. The caller must currently participate in that game; game administration alone does not grant access. Results contain undeleted entries created by the caller anywhere, or referenced by an undeleted tier in a host or participant tier list of any round in the specified game. Entries used only in another game, unattached entries from other users, and deleted entries are excluded. Labels match case-insensitive literal substrings, including literal `%`, `_`, and backslash characters.

Search returns `{ "ok": true, "entries": [...] }`, sorted by label then ID. Optional `limit` (1–100, default 50) and `offset` (nonnegative integer, default 0) paginate results. The search response is private and not cached. There is no frontend integration for these endpoints yet.

### Remaining UI API gaps

A composite game-state endpoint may be useful if the UI otherwise needs several requests to render one game screen.

## Gameplay authorization

Every `/api/games`, `/api/rounds`, and `/api/tier-lists` handler requires a valid
access-token cookie from email/password or Discord sign-in. Missing, invalid, or expired cookies return
`401 UNAUTHORIZED`; authenticated callers without the required role receive
`403 FORBIDDEN` in the shared API error envelope.

- `POST /api/games` accepts `{ name, description, roundCount, pointsTarget?, timeoutDays? }`. The session user is
  the admin and sole initial participant. Legacy `createdBy`/`participants` fields
  are ignored; add other users through the admin-only participant endpoint.
- `GET /api/games` filters in the database to games the caller administers or
  participates in. Clients do not need to fetch all games/users to filter access.
- Only `game.createdBy` may edit game settings, manage participants, create rounds,
  or edit round settings (including the assigned host). The current round host may
  also edit its topic before submitting the canonical tier list.
- Game, round, tier-list, and score reads require current game membership. An admin
  who is no longer enrolled can still manage the game but cannot read participant
  content. Orphaned rounds/tier lists are not publicly readable.
- Guess and tier-list submission `userId` must match the session user, who must be
  enrolled. Only the recorded round host's submission becomes the canonical list.
- Finalizing awards requires `round.hostedBy` to match both the session user and
  the recorded host. The game admin is not implicitly the round host.

The typed frontend client inherits the reduced create-game body from the shared
schema; submission and scoring callers should continue sending their own user ID.

### Round phases

Round responses expose `phase` and `pendingGuessers`. New rounds start in
`awaiting_host`. The host submits the canonical tier list to open `guessing`,
which snapshots the current non-host players who still owe a guess. Existing
legacy guesses count toward completion. At least one non-host player is required.
The last required guess moves the round to `judging`. Host scoring moves it to
`finalized`, and atomically starts the next round or finishes the game.

Guesses and replacements are accepted during `guessing` only. Hosts cannot guess.
The canonical host list and round settings lock once guessing opens. Participant
tier lists remain editable during guessing and judging. Phase violations return
409. Round creation requires the previous round to be finalized.

Players added after guessing opens join the guessing roster on the next round.
Removing a pending player removes their obligation and opens judging when all
remaining guesses are in and at least one guess exists. Submission writes and
scoring lock the game before the round so concurrent actions preserve phase and
submission state without lock inversion. Active games require at least two players;
removing the current host or reducing the roster below two is rejected. The phase migration backfills existing rounds from their tier lists,
guesses, winners, and current game membership.

### Round deadlines

Set an optional future `endsAt` when creating a round or editing it before the
host submits. Otherwise the game's `timeoutDays` (default 1, maximum 365) starts
a guessing window when the host submits. Setting `endsAt` to null restores that
default window. An explicit deadline overrides it for that round.

At the cutoff, rounds with guesses enter `judging`. Late guesses and replacements
receive 409. Empty rounds return to `awaiting_host` with the next different player
in participant order as host. The same round ID and number are retained, previous
tier-list associations are cleared, and their submission events remain in history.
When the replacement host submits, a fresh window of the recorded length starts.
If no other participant exists, the host becomes unassigned so the admin can add
players and assign a host. An expired deadline while still awaiting the original
host must be updated by the admin before that host can submit.

The backend sweeps on startup and every 30 seconds after the previous sweep
completes. Submissions, scoring, and round reads also process expiry, so the
background interval does not allow late guesses. Round locks serialize expiry
with player actions and make repeated sweeps safe across backend instances.
Deadline events use `actor: null` to identify system actions. Scoring preserves
the guessing deadline instead of replacing it with the scoring time.

The migration backfills active rounds' window lengths using the earliest host
submission event, falling back to round creation time for older data. Legacy
awaiting-host rounds without a window receive the one-day default.

### Guess visibility

`GET /api/rounds/:roundId/guesses` returns `{ ok: true, guesses: [...] }` in
creation order, with IDs breaking timestamp ties. Each guess includes its ID,
round, author, text, and creation/update timestamps. The typed frontend client
exposes `api.getRoundGuesses(roundId)`.

Current game membership is required. Before finalization, players see their own
guesses, and the recorded host sees all guesses during `judging`. After
finalization, all current participants see all guesses. Game administration alone
does not grant access. A player with no visible submission receives an empty list.
The server filters by the authenticated user in the database and processes any
expired deadline under the shared round lock before applying visibility rules.
Responses disable caching. Winner IDs, honorable mentions, and score deltas remain
available through the round and score read endpoints.


### Game progression and completion

Games expose `status` (`lobby`, `active`, `finished`), `pointsTarget`, `timeoutDays`,
`winnerIds`, and `finishedAt`. Settings lock when the admin starts the first round;
at least two participants are required. With `pointsTarget: null` (default),
`roundCount` is the number of finalized rounds each current participant must host.
A positive `pointsTarget` instead ends the game when a current player reaches it,
regardless of hosting counts. All tied top scorers are joint winners.

Scoring returns `{ ok, round, scores, game, nextRound }`. An unfinished game gets
one automatic `awaiting_host` round, inheriting the topic and game timeout. The
winning guesser hosts next unless they previously won and someone has not hosted;
then an unhosted player is chosen randomly. In rounds-per-player mode, players
who have exhausted their hosting quota are excluded from selection. The selected
host can change the topic before submitting. Clients follow `nextRound.id` instead
of creating subsequent rounds manually. Legacy games with a finalized last round
can still be continued through the admin round-creation endpoint.

Completion sets `winnerIds` and `finishedAt`, returns `nextRound: null`, removes
the game from participants' `activeGames`, and rejects further gameplay writes.
Historical reads remain available under the existing membership access rules.
Each successful finalization appends one `round_finalized` event containing the
winning guess, next round ID, completion flag, and game winner IDs. Score writes,
events, progression, and active-game cleanup commit in one transaction.

### Verify a complete game locally

The game-flow scenarios run with the PostgreSQL integration suite described below.
They start a local HTTP server using the production router, apply all migrations
inside a unique test database, seed synthetic users, and authenticate with temporary
signed sessions. The tests check both ending modes, ties, host rotation, mention
limits, deadlines, membership changes, and concurrent submissions and scoring.
The HTTP server, database connections, and test database are cleaned up afterward.

Import `postman/game-flow.collection.json` using the Postman v3 collection format.
Each group is independently runnable with three users' local access tokens.
The regular flow plays three rounds to joint winners; the points-target flow
finishes after one round. Both retrieve guesses for judging, follow automatic
progression, retry awards, and verify the final state.

## Authentication boundaries

Users register with email/password or are created after Discord OAuth verifies their identity. `POST /api/users`
is no longer registered. User list/detail reads require a valid access cookie and
remain available to signed-in players for lobby enrollment; they disable caching.
Refresh-token consumption and replacement run in one transaction with a row lock,
so a token can be redeemed once and failed replacement rolls back consumption.
Scoring, including retries of finalized rounds, requires the recorded host to
remain a game participant. A game-row lock serializes that check with removal.

## PostgreSQL integration tests

Unit tests (`pnpm test`) need no database. Refresh-token and game-flow integration tests use the
existing `postgres` client and Drizzle against a real PostgreSQL server, including
two connections competing for the same token and rollback on failed replacement.

From the repository root, run the isolated Docker suite:

```bash
pnpm --filter @tier-list-league/backend run test:integration
```

Vitest global setup starts PostgreSQL 17 with Docker Compose on a dynamically
allocated loopback port, waits for readiness, and removes its containers and
volumes after the suite. Tests run locally; no application image build, Discord
credentials, or running application services are required.

Or supply an existing disposable database:

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/tier_list_league_test \
  pnpm --filter @tier-list-league/backend run test:integration
```

When `TEST_DATABASE_URL` is supplied, global setup uses that database without
starting or stopping Docker. Refresh-token tests create and drop a unique schema.
Game-flow tests create and drop a separate database because the initial application migration explicitly
references the public schema. The database role must be able to create databases,
schemas, tables, and trigger functions. It never uses the application's
`DATABASE_URL` implicitly.


## Email/password and optional Discord sign-in

`JWT_SECRET` is required for sessions. Email/password works without Discord variables.
Discord is enabled only when `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, and
`DISCORD_REDIRECT_URI` are all nonempty; Compose derives the redirect URI from
`APP_PUBLIC_URL`. Missing or partial configuration hides the frontend button and
makes both Discord endpoints return `404 PROVIDER_DISABLED`.

- `GET /api/auth/methods` reports available methods without exposing secrets.
- `POST /api/auth/register` takes JSON `{ name, email, password }` and creates a session.
- `POST /api/auth/sign-in` takes JSON `{ email, password }` and creates a session.
- Existing `/api/auth/me`, `/refresh`, and `/logout` work with either method.

Emails are case-insensitive, unique, and unverified. Registration passwords must be
15–128 characters. Passwords use Node's asynchronous scrypt with a random salt
(N=32768, r=8, p=3), following the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
The database limits registration/sign-in attempts to ten per normalized email in
15 minutes, shared across backend instances. Cookie sessions remain HttpOnly and
SameSite=Lax; use `COOKIE_SECURE=true` when serving over HTTPS.

`email_credential` stores email/password hashes separately from public user data;
it references the same `user` row that can hold a Discord identity. A nullable
`discord_user_id` supports email-only users without inventing Discord IDs. No
automatic linking by unverified email or display name occurs. A future authenticated
account-linking flow can attach Discord to the existing user without moving games
or scores; that flow and password recovery are not included here.

Apply the generated email-password-auth migration before starting the updated app.
The integration suite tests both credential methods against PostgreSQL, including
email registration, duplicate registration races, cookie rotation/revocation,
throttling, disabled Discord, and host submission by an email account.
