import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import user from "./user";

// Credentials belong to the same user as any linked Discord identity.
const emailCredential = pgTable("email_credential", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
});
export default emailCredential;
