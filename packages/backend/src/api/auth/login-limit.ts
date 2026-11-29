import { lte, sql } from "drizzle-orm";
import type { db } from "../../database/client";
import authAttempt from "../../database/schema/auth-attempt";
import { hashToken } from "./tokens";

// Shared across backend processes; count attempts before any password hashing.
export async function allowLoginAttempt(database: typeof db, email: string): Promise<boolean> {
  const now = new Date();
  await database.delete(authAttempt).where(lte(authAttempt.expiresAt, now));
  const [attempt] = await database
    .insert(authAttempt)
    .values({
      key: hashToken(email),
      attempts: 1,
      expiresAt: new Date(now.getTime() + 15 * 60_000),
    })
    .onConflictDoUpdate({
      target: authAttempt.key,
      set: { attempts: sql`${authAttempt.attempts} + 1` },
    })
    .returning();
  return !!attempt && attempt.attempts <= 10;
}
