# GitHub Actions deployment

On a push to `main`, [Deploy sandbox](../.github/workflows/deploy.yml) validates the
code, builds and smoke-tests all three runtime images on a GitHub runner, and
publishes them to GHCR. Both branch CI and deployment call the reusable
[image workflow](../.github/workflows/images.yml), which owns the build, smoke-test,
publication, and test cleanup steps. It passes immutable image digests and the exact commit SHA
to the inline sandbox commands in `deploy.yml` through the platform exec API. The
commands are defined in a quoted heredoc so they expand only inside the sandbox;
the sandbox never builds images.

The remote script holds the existing deployment lock and:

1. Removes unused build cache and unused images on the dedicated Docker daemon.
   Existing containers retain their images; no containers or volumes are pruned.
2. Checks free space on Docker's filesystem (6 GiB minimum by default).
3. Fast-forwards the clean `main` checkout to the workflow's exact commit and pulls
   the three images using a temporary, read-only GitHub job token. A stale workflow
   cannot silently deploy a newer checkout with older images.
4. Checks free space again after pulling, checks the frontend base path, and verifies
   the required images exist. Failures up to this point leave the app running.
5. Stops frontend/backend, runs migrations, and recreates the app without building
   or pulling. If migration fails, it attempts to restart the old containers.
6. Checks the homepage and API through the frontend, then removes unused images and
   build cache again and reports free space.

The brief migration/recreation window still has downtime. Migrations must be
backward-compatible with the previous release for the migration-failure restart to
be useful; this is not a database rollback. A failed recreation or health check
requires inspection and a workflow retry. Previous releases are not retained for
rollback after successful cleanup.

The base Compose file continues to support local builds. The deployment override,
`packages/backend/docker-compose.images.yml`, removes build definitions and selects
published images while keeping the existing Compose project and PostgreSQL volume.
The frontend image contains Next's standalone server, traced runtime dependencies,
and static assets rather than the entire build workspace.

## Sandbox and GitHub setup

Use a **dedicated** Docker daemon: the cleanup intentionally removes all unused
images/cache on it, including unrelated unused images. Keep Docker, modern Compose
(with `!reset` support), Git, Bash, `flock`, `awk`, curl, and a writable `/dev/shm`
available. The existing sandbox's Docker 29.1.3 / Compose 2.40.3 support this setup.
Clone into `/app`, keep a clean `main` checkout, and configure Git access if needed.
Start PostgreSQL using the base Compose file and default project name before the
first deployment; existing installations already have this database and volume.

Keep `APP_PUBLIC_URL`, `JWT_SECRET`, `COOKIE_SECURE=true`, and optional
`DISCORD_CLIENT_ID`/`DISCORD_CLIENT_SECRET` in platform secrets/environment variables.
Bind the endpoint to port 3000 and register the Discord callback when enabled.
No application secrets are needed for image builds.

Create the GitHub environment `sandbox`, restrict deployment branches to `main`,
and configure:

| Setting | Type | Value |
| --- | --- | --- |
| `PLATFORM_API_KEY` | Secret | Platform organization key allowed to execute sandbox commands and read exec status |
| `PLATFORM_SANDBOX_ID` | Secret | Existing running application sandbox ID |
| `PLATFORM_API_URL` | Optional variable | Defaults to `https://platform.adaptstaging.com` |
| `APP_PUBLIC_URL` | Variable | Same public URL as the sandbox; required for URLs with a path prefix |

An omitted GitHub `APP_PUBLIC_URL` builds for the root path, matching existing
root-hosted deployments. Next embeds the path at build time; a mismatch with the
sandbox path fails before stopping the app. Set this variable before switching to
a path-prefixed endpoint and rebuild the images.

The publishing job uses `GITHUB_TOKEN` with `packages: write`; the deployment job
uses a separate `packages: read` token. No new registry secret or PAT is required.
Images are named `ghcr.io/<lowercase-owner>/<repo>-{backend,migrate,frontend}`,
tagged with the commit, linked to the repository, and deployed by digest. Packages
may remain private. If a package with that name already exists, grant this
repository Actions access in its package settings. Registry credentials are sent
as exec environment variables and written only to a private tmpfs directory for
the pull, then removed; they are never included in the script or logged.

GitHub-hosted runners are free for this public repository; the workflow uses no
Actions caches or artifact uploads. GHCR images accumulate in the registry rather
than on the sandbox; manage package retention separately and retain any digest
needed for a planned redeployment. See [GitHub package permissions](https://docs.github.com/en/packages/learn-github-packages/about-permissions-for-github-packages).

Merge to `main` to deploy or use **Actions → Deploy sandbox → Run workflow** on
`main`. Branch CI builds and smoke-tests images without publishing or deploying.
GitHub serializes deployments and the remote lock also protects manual recovery.
The workflow logs the exec ID; inspect the platform output on failure. A remote
exec can continue after GitHub cancellation, so inspect it before retrying.

## Recover the current legacy disk-full deployment

The November 28 failure completed all builds but ran out of space creating the
migration container. Once this workflow is on `main`, use **Actions → Deploy sandbox
→ Run workflow**, select `main`, and choose `recover-legacy` for `mode`. The default
`deploy` mode remains the normal build/publish/deploy path for pushes and manual runs.
Recovery still runs validation, but skips image builds and publication and sends
the inline recovery commands to the sandbox with its usual injected variables.

This mode removes unused build cache and only dangling images before checking
space, preserving the tagged `backend-*` images from the failed legacy build.
It does not fetch Git, log into GHCR, pull, or build. It uses the checkout's base
Compose configuration, runs migrations, starts the app, checks health, and cleans
unused images afterward. Do not advance the checkout to another application
release before recovering: its migrations/configuration must match those images.
After switching to GHCR deployments, recover by rerunning the workflow in `deploy` mode instead.

The default 6 GiB reserve leaves room for VFS container copies and database writes;
set `DEPLOY_MIN_FREE_KIB` in the sandbox environment to tune it after measuring peak
usage. If cleanup cannot reach the reserve, inspect `docker system df`, the Docker
storage driver, and filesystem usage before increasing capacity or lowering it.
Never delete `/var/lib/docker` or prune volumes to recover space: `pgdata` is the
application database. Verify PostgreSQL health after space is restored.

## Storage driver migration

The current sandbox explicitly runs `vfs` with the containerd snapshotter disabled.
VFS deep-copies previous layers, so logical image/cache sizes underestimate its
filesystem footprint. Building on CI and pruning locally removes the recurring
build accumulation without requiring a daemon restart or changing storage format.
See [Docker's VFS explanation](https://docs.docker.com/engine/storage/drivers/vfs-driver/).

A copy-on-write driver remains preferable on a supported host. Read-only inspection
found kernel OverlayFS support and a FUSE device, but that does **not** establish
that nested overlay mounts work on this sandbox's backing filesystem. Do not switch
the production daemon based on those signals alone. Changing driver hides existing
images/containers; see [Docker's migration prerequisites](https://docs.docker.com/engine/storage/drivers/overlayfs-driver/).

For a separate infrastructure migration:

1. Test the platform-supported copy-on-write driver in a disposable sandbox with
   the same backing filesystem, including image pulls, container starts, writes,
   and daemon restarts. Verify the selected driver with `docker info`.
2. After freeing disk, take a PostgreSQL logical backup to storage outside the
   sandbox, verify restoration on the replacement, and preserve the old sandbox.
3. Quiesce application writes, take/restore a final backup, pull the tested image
   digests on the replacement, and verify migrations, homepage, API, and sign-in.
4. Switch the endpoint and GitHub sandbox ID only after verification; retain the
   previous sandbox until the migration is accepted. Plan any rollback around writes
   accepted by the new database rather than blindly switching back.

Deployment commands deliberately do not edit daemon configuration, restart Docker,
resize the disk, recreate the sandbox, or move PostgreSQL data.

## Validation

```bash
node --test scripts/deploy-sandbox.test.mjs
npm run test:production --workspace @tier-list-league/frontend
```

Deployment tests execute the inline workflow commands and verify the submitted payload
for both normal and recovery modes. They exercise insufficient space before/after pull, pull failure,
base-path mismatch, migration failure, legacy recovery, and platform API errors.
The production test runs isolated standalone copies at root and prefixed paths.
The reusable image workflow tests actual Docker runtime images with a disposable PostgreSQL volume,
migrations, pages, JS/CSS assets, and the API proxy. CI also runs lint, typechecks,
unit tests, and PostgreSQL integration tests.
