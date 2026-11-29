# tier-list-league

Web app monorepo (npm workspaces).

## Packages

- `packages/frontend` — Next.js + React + Tailwind app. `api/api.ts` is the typed client for the backend.
- `packages/backend` — Node API with a PostgreSQL database managed by Drizzle, runnable via Docker.
- `packages/api-schema` — shared zod mini request/response schemas plus a typecheck per payload. Import `@tier-list-league/api-schema` for schemas and typechecks, or `@tier-list-league/api-schema/types` for types only.

## Local development

```bash
nvm use
npm install
cp .env.example .env
# Set JWT_SECRET in .env to a random value (e.g. openssl rand -hex 32).
# Start local PostgreSQL.
npm run db:migrate --workspace @tier-list-league/backend
npm run dev
```

Open http://localhost:3000. The Next.js frontend owns the public listener on port 3000 and proxies `/api/*` to the backend's internal listener on port 3001, so both the UI and API share one origin:

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/users
```

Two processes cannot bind the same TCP port. Port 3001 is an implementation detail used only between the Next proxy and backend; browser and frontend code should use relative `/api/*` URLs on port 3000.

`JWT_SECRET` is required: set it in the root `.env` or export it in your shell.
Startup fails if it is missing or blank; the app does not generate or write secrets.

All application configuration lives in the repository root `.env`; see [`.env.example`](.env.example) for supported variables. Backend dev/start, Drizzle commands, avatar seeding, integration tests, and frontend dev/build/start load it automatically, including when invoked from a package directory. Exported environment variables take precedence. Unit tests remain independent of local configuration. Move existing package `.env` or `.env.local` settings into this file and remove the old files. Never put secrets in `NEXT_PUBLIC_*` variables.

`npm run compose -- up --build -d` uses the same root `.env`. Compose substitutes its internal database and proxy addresses and fixed container ports; local `DATABASE_URL`, `BACKEND_URL`, and `PORT` apply to host processes. Injected deployment variables still work without a file via the deployment script.

## Tooling

- Node `24.18.0` (see `.nvmrc`; run `nvm use`).
- TypeScript 7 for type-checking (installed as the `tsc-native` alias; each package exposes `npm run typecheck`).
- Biome for lint + format (`npm run check`, `npm run format`). Format-on-save is preconfigured for VS Code in `.vscode/`.

## Common commands

```bash
npm run dev         # frontend + backend; public origin is localhost:3000
npm run check       # biome lint + format check
npm run typecheck   # type-check every workspace
```

## Prefixed production URLs

For an ingress-mounted app, set the full `APP_PUBLIC_URL` (including its pathname) during
frontend build and start. Forward that pathname intact to Next; configure backend OAuth URLs
with the same prefix. See [frontend production routing](packages/frontend/README.md#production-behind-an-ingress-prefix)
for configuration and root/prefixed production verification commands.

## Docker deployment

The [full-app Compose setup](packages/backend/README.md#run-the-full-app-with-docker-compose) starts PostgreSQL, migrations, the backend, and the production frontend. Bind the platform endpoint to port 3000.

To deploy automatically from `main` using GitHub Actions secrets and a standard free
runner for this public repository, follow the [sandbox deployment setup](.github/workflows/DEPLOYMENT.md).

## Continuous integration

The `CI` workflow runs `npm run lint`, `npm run typecheck`, and `npm test` on every
push and merge queue update. The `Lint, typecheck, test` check is required for `main` by
the repository's GitHub ruleset. It uses a standard Ubuntu runner with caching disabled.
