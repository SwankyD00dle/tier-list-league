import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseEnv } from "node:util";
import { ensureDevSecret } from "./dev-secret.mjs";

for (const contents of [undefined, "DATABASE_URL=example", 'JWT_SECRET="" # blank\nPORT=3001\n']) {
  test(`generates and persists a stable secret with ${contents === undefined ? "no file" : "existing settings"}`, () => {
    const root = mkdtempSync(join(tmpdir(), "league-secret-"));
    try {
      const file = join(root, ".env");
      if (contents !== undefined) writeFileSync(file, contents);
      const env = {};
      ensureDevSecret(file, env);
      assert.match(env.JWT_SECRET, /^[a-f0-9]{64}$/);
      const saved = readFileSync(file, "utf8");
      assert.equal(parseEnv(saved).JWT_SECRET, env.JWT_SECRET);
      if (contents?.includes("DATABASE_URL")) assert.equal(parseEnv(saved).DATABASE_URL, "example");
      if (contents?.includes("PORT")) assert.equal(parseEnv(saved).PORT, "3001");
      const nextEnv = {};
      ensureDevSecret(file, nextEnv);
      assert.equal(nextEnv.JWT_SECRET, env.JWT_SECRET);
      assert.equal(readFileSync(file, "utf8"), saved);
      ensureDevSecret(file, { JWT_SECRET: "shell-secret" });
      assert.equal(readFileSync(file, "utf8"), saved);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}

test("an injected secret needs no env file", () => {
  const env = { JWT_SECRET: "injected-secret" };
  ensureDevSecret("/does-not-exist/.env", env);
  assert.equal(env.JWT_SECRET, "injected-secret");
});
