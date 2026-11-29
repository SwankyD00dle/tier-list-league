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
  entries: uuid("tiered_entry_ids").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

type Tier = typeof tier.$inferSelect;

const tieredEntry = pgTable("tiered_entry", {
  id: uuid("tiered_entry_id").defaultRandom().primaryKey(),
  label: text("label").notNull(),
  photoUrl: text("photo_url"),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => user.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

type TieredEntry = typeof tieredEntry.$inferSelect;

export type { Tier, TieredEntry, TierList };
export { tier, tieredEntry };
export default tierList;
