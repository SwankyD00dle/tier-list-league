import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

// Resolve from this module so workspace and root commands use the same file.
// Node preserves values already supplied by the shell or deployment environment.
try {
  loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url)));
} catch (error) {
  if (error.code !== "ENOENT") {
    throw error;
  }
}
