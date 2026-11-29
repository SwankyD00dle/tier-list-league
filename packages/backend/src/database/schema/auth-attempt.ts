import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const authAttempt = pgTable("auth_attempt", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export default authAttempt;
