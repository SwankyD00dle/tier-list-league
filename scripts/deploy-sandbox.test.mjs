import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

// Exercise the exact shell sent to the sandbox, including its quoted heredoc.
const workflow = await readFile(
  new URL("../.github/workflows/deploy.yml", import.meta.url),
  "utf8",
);
const deploymentStep = workflow
  .split("      - name: Update and restart application\n")[1]
  .split("        run: |\n")[1]
  .split("        env:\n")[0]
  .split("\n")
  .map((line) => line.slice(10))
  .join("\n");
const sandboxScript = deploymentStep
  .split("script=$(cat <<'SANDBOX_SCRIPT'\n")[1]
  .split("\nSANDBOX_SCRIPT\n")[0];

test("deployment protects the running app during preflight failures and preserves the database", async () => {
  const { mkdtemp, mkdir, readFile, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { spawnSync } = await import("node:child_process");
  const directory = await mkdtemp(join(tmpdir(), "tier-deploy-test-"));
  try {
    const bin = join(directory, "bin");
    await mkdir(bin);
    const fake = `#!/bin/bash
name=$(basename "$0")
echo "$name $*" >>"$COMMAND_LOG"
case "$name $*" in
  'git branch --show-current') echo main ;;
  'git rev-parse HEAD') echo "$DEPLOY_SHA" ;;
  'docker info --format {{.DockerRootDir}}') echo /var/lib/docker ;;
  'docker login'*) cat >/dev/null ;;
  *'config --images') printf '%s\\n' postgres:17-alpine backend:test frontend:test migrate:test ;;
  *' pull backend frontend migrate')
    touch "$PULL_MARKER"
    if [[ "$SCENARIO" == pull-failure ]]; then exit 1; fi ;;
  *' run --rm --no-deps --pull never migrate')
    if [[ "$SCENARIO" == migration-failure ]]; then exit 1; fi ;;
  'df -Pk '*)
    free=12000000
    if [[ "$SCENARIO" == low-space || ( "$SCENARIO" == low-after-pull && -f "$PULL_MARKER" ) ]]; then free=1; fi
    printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n/dev/test 30000000 10000000 %s 33%% /\\n' "$free" ;;
esac
`;
    for (const command of ["git", "docker", "curl", "flock", "df"]) {
      await writeFile(join(bin, command), fake, { mode: 0o755 });
    }
    const script = sandboxScript
      .replace("cd /app", 'cd "$TEST_APP"')
      .replace("/tmp/tier-list-league-deploy.lock", `${directory}/deploy.lock`);
    for (const scenario of [
      "success",
      "low-space",
      "low-after-pull",
      "pull-failure",
      "migration-failure",
      "path-mismatch",
      "recover",
    ]) {
      const log = join(directory, `commands-${scenario}`);
      const result = spawnSync("bash", ["-c", script], {
        encoding: "utf8",
        timeout: 5000,
        env: {
          ...process.env,
          PATH: `${bin}:${process.env.PATH}`,
          TEST_APP: directory,
          COMMAND_LOG: log,
          PULL_MARKER: join(directory, `pulled-${scenario}`),
          SCENARIO: scenario,
          DEPLOY_MODE: scenario === "recover" ? "recover-legacy" : "deploy",
          DEPLOY_SHA: "a".repeat(40),
          BACKEND_IMAGE:
            scenario === "recover" ? "" : `ghcr.io/owner/backend@sha256:${"b".repeat(64)}`,
          MIGRATE_IMAGE:
            scenario === "recover" ? "" : `ghcr.io/owner/migrate@sha256:${"c".repeat(64)}`,
          FRONTEND_IMAGE:
            scenario === "recover" ? "" : `ghcr.io/owner/frontend@sha256:${"d".repeat(64)}`,
          REGISTRY_USER: "test-user",
          REGISTRY_TOKEN: "sensitive-registry-token",
          APP_PUBLIC_URL: "https://example.test/ingress/app",
          DEPLOY_BASE_PATH: scenario === "path-mismatch" ? "" : "/ingress/app",
        },
      });
      const success = ["success", "recover"].includes(scenario);
      assert.equal(result.status, success ? 0 : 1, `${scenario}: ${result.stderr}`);
      const commands = (await readFile(log, "utf8")).trim().split("\n");
      assert(!`${result.stdout}${result.stderr}${commands}`.includes("sensitive-registry-token"));
      assert(
        !commands.some((line) =>
          / down|--volumes|container prune|system prune|stop.* db| build$/.test(line),
        ),
      );
      const stopped = commands.findIndex((line) => line.endsWith("stop frontend backend"));
      const migrated = commands.findIndex((line) => line.endsWith("--pull never migrate"));
      const started = commands.findIndex((line) => line.includes(" up -d "));
      if (["low-space", "low-after-pull", "pull-failure", "path-mismatch"].includes(scenario)) {
        assert.equal(stopped, -1, `Must leave old app running: ${scenario}`);
        assert.equal(migrated, -1);
        assert.equal(started, -1);
      } else {
        assert(stopped >= 0 && migrated > stopped);
        if (success) {
          assert(started > migrated);
          assert(
            commands.some((line) => line.includes("http://127.0.0.1:3000/ingress/app/api/health")),
          );
          const healthy = commands.findLastIndex((line) => line.startsWith("curl "));
          assert(commands.lastIndexOf("docker image prune --all --force") > healthy);
        } else {
          assert.equal(started, -1);
          assert(commands.some((line) => line.endsWith(" start backend frontend")));
          assert.equal(
            commands.filter((line) => line === "docker image prune --all --force").length,
            1,
          );
        }
      }
      if (scenario === "success") {
        const pull = commands.findIndex((line) => line.endsWith("pull backend frontend migrate"));
        assert(pull >= 0 && pull < stopped);
        assert.equal(commands.filter((line) => line.startsWith("df -Pk ")).length, 2);
      }
      if (scenario === "recover") {
        assert(
          !commands.some(
            (line) =>
              line.startsWith("git ") || line.includes("login") || line.includes(" pull backend"),
          ),
        );
        assert(commands.indexOf("docker image prune --force") < stopped);
        assert(commands.indexOf("docker image prune --all --force") > started);
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("workflow submits the script and handles exec success, failure and API errors", async () => {
  const { mkdtemp, readFile, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { spawnSync } = await import("node:child_process");
  const directory = await mkdtemp(join(tmpdir(), "tier-workflow-test-"));
  try {
    await writeFile(
      join(directory, "curl"),
      `#!/bin/bash
set -eu
output=''
payload=''
while (( $# )); do
  case "$1" in
    --output) output=$2; shift ;;
    --data) payload=$2; shift ;;
  esac
  shift
done
if [[ "$RESULT" == api-error ]]; then exit 22; fi
if [[ -n "$payload" ]]; then
  printf '%s' "$payload" >"$PAYLOAD_FILE"
  echo '{"id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}' >"$output"
elif [[ ! -f "$POLL_MARKER" ]]; then
  touch "$POLL_MARKER"
  echo '{"status":"running"}' >"$output"
else
  printf '%s' "$RESULT" >"$output"
fi
`,
      { mode: 0o755 },
    );
    await writeFile(join(directory, "sleep"), "#!/bin/bash\nexit 0\n", { mode: 0o755 });
    const cases = [
      ['{"status":"exited","exitCode":0}', true],
      ['{"status":"exited","exitCode":1,"stderr":"sensitive output"}', false],
      ['{"status":"timed_out","exitCode":null}', false],
      ["api-error", false],
      ['{"status":"exited","exitCode":0}', true, "recover-legacy"],
    ];
    for (const [index, [response, success, mode = "deploy"]] of cases.entries()) {
      const payloadFile = join(directory, `payload-${index}`);
      const result = spawnSync("bash", ["-c", deploymentStep], {
        encoding: "utf8",
        timeout: 5000,
        env: {
          ...process.env,
          PATH: `${directory}:${process.env.PATH}`,
          PLATFORM_API_URL: "https://platform.example.com",
          PLATFORM_API_KEY: "test-key",
          PLATFORM_SANDBOX_ID: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
          DEPLOY_MODE: mode,
          GITHUB_SHA: "a".repeat(40),
          BACKEND_IMAGE: "backend-digest",
          MIGRATE_IMAGE: "migrate-digest",
          FRONTEND_IMAGE: "frontend-digest",
          DEPLOY_BASE_PATH: "/ingress/test",
          REGISTRY_USER: "actor",
          REGISTRY_TOKEN: "ephemeral-registry-token",
          RESULT: response,
          PAYLOAD_FILE: payloadFile,
          POLL_MARKER: join(directory, `poll-${index}`),
        },
      });
      assert.equal(result.status === 0, success, result.stderr);
      assert.ok(!`${result.stdout}${result.stderr}`.includes("sensitive output"));
      if (response !== "api-error") {
        const payload = JSON.parse(await readFile(payloadFile, "utf8"));
        assert.equal(payload.cwd, "/app");
        assert.deepEqual(payload.env, {
          DEPLOY_MODE: mode,
          DEPLOY_SHA: "a".repeat(40),
          BACKEND_IMAGE: "backend-digest",
          MIGRATE_IMAGE: "migrate-digest",
          FRONTEND_IMAGE: "frontend-digest",
          DEPLOY_BASE_PATH: "/ingress/test",
          REGISTRY_USER: "actor",
          REGISTRY_TOKEN: "ephemeral-registry-token",
        });
        assert(!`${result.stdout}${result.stderr}`.includes("ephemeral-registry-token"));
        assert.deepEqual(payload.argv.slice(0, 2), ["bash", "-lc"]);
        assert.equal(payload.argv[2], sandboxScript);
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
