ALTER TABLE "tiered_entry" ADD COLUMN "last_used_at" timestamp with time zone;
--> statement-breakpoint
-- Each persisted tier represents a submission, including retired tiers.
-- Entries never used by a tier remain null.
UPDATE "tiered_entry" AS entry
SET "last_used_at" = usage.last_used_at
FROM (
  SELECT used.entry_id, max(tier.created_at) AS last_used_at
  FROM "tier" AS tier
  CROSS JOIN LATERAL unnest(tier.tiered_entry_ids) AS used(entry_id)
  GROUP BY used.entry_id
) AS usage
WHERE entry.tiered_entry_id = usage.entry_id;
