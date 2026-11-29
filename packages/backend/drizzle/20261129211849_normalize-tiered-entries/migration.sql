CREATE TABLE "tiered_entry" (
	"tiered_entry_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"label" text NOT NULL,
	"photo_url" text
);
--> statement-breakpoint
ALTER TABLE "tier" ADD COLUMN "tiered_entry_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
-- Existing strings inherit the owning list's creator and the tier's timestamps.
-- Refuse to invent an author for nonempty tiers without a unique known owner.
DO $$
DECLARE
  tier_row record;
  creator_id uuid;
  creator_count integer;
  item_label text;
  item_id uuid;
  item_ids uuid[];
BEGIN
  FOR tier_row IN SELECT * FROM "tier" LOOP
    item_ids := ARRAY[]::uuid[];
    IF cardinality(tier_row.data) > 0 THEN
      SELECT count(DISTINCT created_by), min(created_by::text)::uuid
        INTO creator_count, creator_id
        FROM "tier_list" WHERE tier_row.tier_id = ANY(tier_ids);
      IF creator_count != 1 THEN
        RAISE EXCEPTION 'Cannot migrate tier %: expected one known creator', tier_row.tier_id;
      END IF;
      FOREACH item_label IN ARRAY tier_row.data LOOP
        item_id := gen_random_uuid();
        INSERT INTO "tiered_entry" ("tiered_entry_id", "created_by", "created_at", "deleted_at", "label")
        VALUES (item_id, creator_id, tier_row.created_at, tier_row.deleted_at, item_label);
        item_ids := array_append(item_ids, item_id);
      END LOOP;
    END IF;
    UPDATE "tier" SET "tiered_entry_ids" = item_ids WHERE "tier_id" = tier_row.tier_id;
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE "tier" DROP COLUMN "data";--> statement-breakpoint
ALTER TABLE "tiered_entry" ADD CONSTRAINT "tiered_entry_created_by_user_user_id_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("user_id");