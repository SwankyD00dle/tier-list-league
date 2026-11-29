import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { expect, inject, it } from "vitest";

it("migrates JSON tiers without losing labels, duplicate items, empty tiers, or timestamps", async () => {
  const connection = postgres(inject("testDatabaseUrl"), { max: 1 });
  const schema = `tier_migration_${randomUUID().replaceAll("-", "")}`;
  const id = randomUUID();
  const emptyId = randomUUID();
  const data = { Favorites: ["Pizza", "Pizza", "日本語"], Empty: [], "No thanks": ["Soup"] };
  const timestamp = new Date("2026-01-01T00:00:00Z");
  try {
    await connection.begin(async (tx) => {
      await tx.unsafe(`CREATE SCHEMA ${schema}`);
      await tx.unsafe(`SET LOCAL search_path TO ${schema}`);
      await tx.unsafe(`CREATE TABLE tier_list (
        tier_list_id uuid PRIMARY KEY, tier_list_data jsonb NOT NULL,
        created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL
      )`);
      await tx`INSERT INTO tier_list VALUES (${id}, ${tx.json(data)}, ${timestamp}, ${timestamp}), (${emptyId}, '{}', ${timestamp}, ${timestamp})`;
      const migration = readFileSync(
        new URL(
          "../../../drizzle/20261129205649_normalize-tiers/migration.sql",
          import.meta.url,
        ),
        "utf8",
      );
      await tx.unsafe(migration);
      const [list] = await tx`SELECT * FROM tier_list WHERE tier_list_id = ${id}`;
      expect(list?.tier_list_data).toBeUndefined();
      expect(list?.tier_ids).toHaveLength(3);
      const entries = await tx`SELECT * FROM tier`;
      expect(Object.fromEntries(entries.map((entry) => [entry.label, entry.data]))).toEqual(data);
      expect(new Set(list?.tier_ids)).toEqual(
        new Set(entries.map((entry) => entry.tier_id)),
      );
      for (const entry of entries) {
        expect(entry.created_at).toEqual(timestamp);
        expect(entry.updated_at).toEqual(timestamp);
        expect(entry.deleted_at).toBeNull();
      }
      const [empty] = await tx`SELECT * FROM tier_list WHERE tier_list_id = ${emptyId}`;
      expect(empty?.tier_ids).toEqual([]);
      await tx.unsafe(`DROP SCHEMA ${schema} CASCADE`);
    });
  } finally {
    await connection.end();
  }
});
