import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";

export function ensureDevSecret(envFile, env = process.env) {
  if (env.JWT_SECRET?.trim()) return;

  let contents = "";
  try {
    contents = readFileSync(envFile, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const existing = parseEnv(contents).JWT_SECRET;
  if (existing?.trim()) {
    env.JWT_SECRET = existing;
    return;
  }

  const secret = randomBytes(32).toString("hex");
  const emptyAssignment =
    /^[\t ]*(?:export[\t ]+)?JWT_SECRET[\t ]*=[\t ]*(?:""|'')?[\t ]*(?:#[^\r\n]*)?\r?$/gm;
  contents = contents.replace(emptyAssignment, `JWT_SECRET=${secret}`);
  if (parseEnv(contents).JWT_SECRET !== secret) {
    contents += `${contents && !contents.endsWith("\n") ? "\n" : ""}JWT_SECRET=${secret}\n`;
  }
  writeFileSync(envFile, contents, { mode: 0o600 });
  env.JWT_SECRET = secret;
  console.log("Generated JWT_SECRET in the root .env for local development.");
}
