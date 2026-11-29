import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import user from "./user";

const tierList = pgTable("tier_list", {
  id: uuid("tier_list_id").unique().primaryKey(),
  createdBy: uuid("created_by").references(() => user.id),
  entries: uuid("tier_ids").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

type TierList = typeof tierList.$inferSelect;

const tier = pgTable("tier", {
  id: uuid("tier_id").defaultRandom().primaryKey(),
  label: text("label").notNull(),
  colorHex: text("color_hex"),
  data: text("data").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

type Tier = typeof tier.$inferSelect;

export type { Tier, TierList };
export { tier };
export default tierList;
