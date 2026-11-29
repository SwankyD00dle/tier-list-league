import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// OWASP's scrypt configuration: N=2^15, r=8, p=3 (32 MiB).
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const prefix = "scrypt-32768-8-3";
function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${prefix}$${salt.toString("hex")}$${key.toString("hex")}`;
}
// Unknown accounts still perform the same expensive derivation.
const dummyHash = `${prefix}$${"00".repeat(16)}$${"00".repeat(64)}`;
export async function verifyPassword(password: string, stored = dummyHash): Promise<boolean> {
  const [format, salt, hash] = stored.split("$");
  if (
    format !== prefix ||
    !salt ||
    !/^[0-9a-f]{32}$/.test(salt) ||
    !hash ||
    !/^[0-9a-f]{128}$/.test(hash)
  )
    return false;
  return timingSafeEqual(
    await derive(password, Buffer.from(salt, "hex")),
    Buffer.from(hash, "hex"),
  );
}
