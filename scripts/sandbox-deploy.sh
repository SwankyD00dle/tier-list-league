set -euo pipefail
cd /app
# Also serialize remote executions if a GitHub job is cancelled while its exec continues.
exec 9>/tmp/tier-list-league-deploy.lock
flock -n 9

recover=false
case "${1:-}" in
  '') ;;
  --recover) recover=true ;;
  *) echo 'Usage: bash scripts/sandbox-deploy.sh [--recover]' >&2; exit 2 ;;
esac

# This is a dedicated application Docker daemon. Never prune volumes or remove
# containers: existing containers keep their images available for recovery.
docker builder prune --all --force
if "$recover"; then
  # Preserve the tagged images already built by the failed legacy deployment.
  docker image prune --force
else
  docker image prune --all --force
fi

docker_root=$(docker info --format '{{.DockerRootDir}}')
minimum_free=${DEPLOY_MIN_FREE_KIB:-6291456}
[[ "$minimum_free" =~ ^[1-9][0-9]*$ ]]
check_space() {
  local available
  available=$(df -Pk "$docker_root" | awk 'NR == 2 {print $4}')
  [[ "$available" =~ ^[0-9]+$ ]]
  df -h "$docker_root"
  if (( available < minimum_free )); then
    echo "Deployment requires at least $minimum_free KiB free; only $available KiB available. App containers have not been stopped." >&2
    return 1
  fi
}
check_space

compose=(docker compose -f packages/backend/docker-compose.yml)
auth_directory=''
finish() {
  local status=$?
  if [[ -n "$auth_directory" ]]; then rm -rf -- "$auth_directory"; fi
  if (( status != 0 )); then
    echo 'Deployment failed; inspect the exec output before retrying.' >&2
    df -h "$docker_root" >&2 || true
  fi
}
trap finish EXIT

if ! "$recover"; then
  : "${DEPLOY_SHA:?Missing DEPLOY_SHA}"
  [[ "$DEPLOY_SHA" =~ ^[a-f0-9]{40}$ ]]
  for image in "${BACKEND_IMAGE:?}" "${MIGRATE_IMAGE:?}" "${FRONTEND_IMAGE:?}"; do
    [[ "$image" =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]]
  done
  test "$(git branch --show-current)" = main
  git diff --quiet
  git diff --cached --quiet
  git fetch origin "$DEPLOY_SHA"
  git merge --ff-only "$DEPLOY_SHA"
  test "$(git rev-parse HEAD)" = "$DEPLOY_SHA"
  compose+=(-f packages/backend/docker-compose.images.yml)
  "${compose[@]}" config --quiet

  # The workflow supplies a short-lived, read-only job token, not a stored PAT.
  # Use tmpfs so credentials do not consume the application disk or persist.
  auth_directory=$(mktemp -d /dev/shm/tier-list-registry.XXXXXX)
  export DOCKER_CONFIG="$auth_directory"
  printf '%s' "${REGISTRY_TOKEN:?Missing REGISTRY_TOKEN}" | docker login ghcr.io \
    --username "${REGISTRY_USER:?Missing REGISTRY_USER}" --password-stdin >/dev/null
  unset REGISTRY_TOKEN
  "${compose[@]}" pull backend frontend migrate
  rm -rf -- "$auth_directory"
  auth_directory=''
  unset DOCKER_CONFIG
else
  "${compose[@]}" config --quiet
fi

# Pulls can consume substantial space under VFS. Fail before downtime if they
# leave insufficient room for new container layers and PostgreSQL writes.
check_space
[[ "${APP_PUBLIC_URL:-http://localhost:3000}" =~ ^https?://[^/?#]+(/[^?#]*)?$ ]]
health_path=${BASH_REMATCH[1]%/}
if ! "$recover" && [[ "$health_path" != "${DEPLOY_BASE_PATH:-}" ]]; then
  echo 'Image base path differs from sandbox APP_PUBLIC_URL; set the matching GitHub sandbox environment variable before rebuilding.' >&2
  exit 1
fi
# Ensure all images exist before stopping anything, including manual recovery.
"${compose[@]}" config --images | while IFS= read -r image; do
  docker image inspect "$image" >/dev/null
done

# Keep the old containers until migrations succeed so they can be restarted if
# migration fails. Migrations must remain compatible with the previous release.
"${compose[@]}" stop frontend backend
if ! "${compose[@]}" run --rm --no-deps --no-build --pull never migrate; then
  echo 'Migration failed; restarting the previous app containers.' >&2
  "${compose[@]}" start backend frontend || true
  exit 1
fi
"${compose[@]}" up -d --no-deps --no-build --pull never --wait backend frontend
for attempt in {1..60}; do
  if curl --fail --silent --max-time 5 "http://127.0.0.1:3000$health_path/api/health" >/dev/null && \
     curl --fail --silent --max-time 5 "http://127.0.0.1:3000$health_path/" >/dev/null; then
    # Remove superseded images only once the new release is healthy. No volumes.
    docker image prune --all --force
    docker builder prune --all --force
    df -h "$docker_root"
    exit 0
  fi
  sleep 2
done
echo 'Application health check failed' >&2
exit 1
