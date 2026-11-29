CREATE TABLE "tier" (
	"tier_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"label" text NOT NULL,
	"data" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "tier_list" ADD COLUMN "tier_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
-- Preserve every tier (including empty tiers) before removing the JSON payload.
DO $$
DECLARE
  list_row record;
  tier_row record;
  entry_id uuid;
  entry_ids uuid[];
BEGIN
  FOR list_row IN SELECT * FROM "tier_list" LOOP
    entry_ids := ARRAY[]::uuid[];
    FOR tier_row IN SELECT key, value FROM jsonb_each(list_row.tier_list_data) LOOP
      entry_id := gen_random_uuid();
      INSERT INTO "tier" ("tier_id", "label", "data", "created_at", "updated_at")
      VALUES (
        entry_id,
        tier_row.key,
        ARRAY(SELECT jsonb_array_elements_text(tier_row.value)),
        list_row.created_at,
        list_row.updated_at
      );
      entry_ids := array_append(entry_ids, entry_id);
    END LOOP;
    UPDATE "tier_list" SET "tier_ids" = entry_ids WHERE "tier_list_id" = list_row.tier_list_id;
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE "tier_list" DROP COLUMN "tier_list_data";
