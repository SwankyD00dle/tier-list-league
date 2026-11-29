import { jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import user from "./user";

const tierList = pgTable("tier_list", {
  id: uuid("tier_list_id").unique().primaryKey(),
  createdBy: uuid("created_by").references(() => user.id),
  data: jsonb("tier_list_data").notNull().$type<TierEntry>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

type TierList = typeof tierList.$inferSelect;

type TierEntry = {
  [key: string]: string[]; // Each tier contains submitted item text
};

export type { TierEntry, TierList };
export default tierList;
