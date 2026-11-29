import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

for (const workspace of [".", "packages/backend", "packages/frontend"]) {
  test(`loads the root env from ${workspace} with shell precedence`, () => {
    const root = mkdtempSync(join(tmpdir(), "league-env-"));
    try {
      mkdirSync(join(root, "scripts"));
      const cwd = join(root, workspace);
      mkdirSync(cwd, { recursive: true });
      const loader = join(root, "scripts/load-env.mjs");
      copyFileSync(new URL("./load-env.mjs", import.meta.url), loader);
      writeFileSync(join(root, ".env"), "LEAGUE_ENV_TEST=from-file\nLEAGUE_ENV_OVERRIDE=file\n");
      const result = spawnSync(
        process.execPath,
        [
          "--import",
          loader,
          "--eval",
          "console.log(JSON.stringify([process.env.LEAGUE_ENV_TEST, process.env.LEAGUE_ENV_OVERRIDE]))",
        ],
        { cwd, env: { LEAGUE_ENV_OVERRIDE: "shell" }, encoding: "utf8" },
      );
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout), ["from-file", "shell"]);
      rmSync(join(root, ".env"));
      const withoutFile = spawnSync(process.execPath, ["--import", loader, "--eval", ""], {
        cwd,
        env: {},
        encoding: "utf8",
      });
      assert.equal(withoutFile.status, 0, withoutFile.stderr);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}
