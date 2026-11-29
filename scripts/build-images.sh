set -euo pipefail
# Run on a CI runner (or development host), never on the application sandbox.
cd "$(dirname "$0")/.."
export APP_PUBLIC_URL=${APP_PUBLIC_URL:-http://localhost:3000}
export BACKEND_IMAGE=tier-list-league-backend:test
export MIGRATE_IMAGE=tier-list-league-migrate:test
export FRONTEND_IMAGE=tier-list-league-frontend:test
source_url="https://github.com/${GITHUB_REPOSITORY:-SwankyD00dle/tier-list-league}"
for target in runtime migrate; do
  image=$BACKEND_IMAGE
  if [[ "$target" == migrate ]]; then image=$MIGRATE_IMAGE; fi
  docker build --label "org.opencontainers.image.source=$source_url" \
    --target "$target" -f packages/backend/Dockerfile -t "$image" .
done
docker build --label "org.opencontainers.image.source=$source_url" \
  --build-arg "APP_PUBLIC_URL=$APP_PUBLIC_URL" \
  --build-arg BACKEND_URL=http://backend:3001 \
  -f packages/frontend/Dockerfile -t "$FRONTEND_IMAGE" .

# Test the actual runtime images, migrations, static assets and API proxy before
# publishing. This is an isolated CI project with a disposable database.
export JWT_SECRET=ci-only-image-smoke-test-secret-not-for-production
compose=(docker compose -p tier-list-image-test -f packages/backend/docker-compose.yml -f packages/backend/docker-compose.images.yml)
trap '"${compose[@]}" down --volumes --remove-orphans' EXIT
"${compose[@]}" up -d --wait db
"${compose[@]}" run --rm --no-deps --no-build --pull never migrate
"${compose[@]}" up -d --no-deps --no-build --pull never --wait backend frontend
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
const prefix = new URL(process.env.APP_PUBLIC_URL).pathname.replace(/\/$/, '');
const origin = 'http://127.0.0.1:3000';
let response;
for (let attempt = 0; attempt < 60; attempt++) {
  try {
    response = await fetch(`${origin}${prefix}/api/health`, { signal: AbortSignal.timeout(2000) });
    if (response.ok) break;
  } catch {}
  await new Promise(resolve => setTimeout(resolve, 1000));
}
assert(response?.ok, 'API proxy did not become healthy');
for (const page of ['/', '/game', '/game/00000000-0000-4000-8000-000000000001']) {
  const result = await fetch(`${origin}${prefix}${page}`);
  assert(result.ok, `Page failed: ${page}`);
  const html = await result.text();
  const assets = [...html.matchAll(/(?:src|href)="([^" ]*\/_next\/static\/[^" ]+)"/g)].map(match => match[1]);
  assert(assets.some(asset => asset.endsWith('.js')), 'Missing JS');
  assert(assets.some(asset => asset.endsWith('.css')), 'Missing CSS');
  for (const asset of new Set(assets)) assert((await fetch(`${origin}${asset}`)).ok, `Missing asset: ${asset}`);
}
console.log('Runtime images passed migrations, pages, assets and API health checks.');
JS
