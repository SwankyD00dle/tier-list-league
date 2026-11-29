import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { expect, inject, it } from "vitest";

it.each([true, false])(
  "migrates tier contents only with a known creator (%s)",
  async (hasCreator) => {
    const connection = postgres(inject("testDatabaseUrl"), { max: 1 });
    const schema = `tiered_entry_migration_${randomUUID().replaceAll("-", "")}`;
    const userId = randomUUID();
    const tierId = randomUUID();
    const emptyId = randomUUID();
    const timestamp = new Date("2026-01-01T00:00:00Z");
    const labels = ["Pizza", "Pizza", "日本語"];
    try {
      const migration = connection.begin(async (tx) => {
        await tx.unsafe(`CREATE SCHEMA ${schema}`);
        await tx.unsafe(`SET LOCAL search_path TO ${schema}`);
        await tx.unsafe(`CREATE TABLE "user" (user_id uuid PRIMARY KEY);
        CREATE TABLE tier (tier_id uuid PRIMARY KEY, data text[] NOT NULL, created_at timestamptz NOT NULL, deleted_at timestamptz);
        CREATE TABLE tier_list (tier_ids uuid[] NOT NULL, created_by uuid);`);
        await tx`INSERT INTO "user" VALUES (${userId})`;
        await tx`INSERT INTO tier VALUES (${tierId}, ${labels}, ${timestamp}, NULL), (${emptyId}, '{}', ${timestamp}, NULL)`;
        await tx`INSERT INTO tier_list VALUES (${[tierId, emptyId]}, ${hasCreator ? userId : null})`;
        await tx.unsafe(
          readFileSync(
            new URL(
              "../../../drizzle/20261129211849_normalize-tiered-entries/migration.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        const [stored] = await tx`SELECT * FROM tier WHERE tier_id = ${tierId}`;
        const rows = await tx`SELECT * FROM tiered_entry`;
        expect(stored?.data).toBeUndefined();
        expect(rows).toHaveLength(3);
        expect(new Set(stored?.tiered_entry_ids).size).toBe(3);
        expect(
          stored?.tiered_entry_ids.map(
            (id: string) => rows.find((row) => row.tiered_entry_id === id)?.label,
          ),
        ).toEqual(labels);
        for (const row of rows) {
          expect(row.created_by).toBe(userId);
          expect(row.created_at).toEqual(timestamp);
          expect(row.deleted_at).toBeNull();
          expect(row.photo_url).toBeNull();
        }
        const [empty] = await tx`SELECT * FROM tier WHERE tier_id = ${emptyId}`;
        expect(empty?.tiered_entry_ids).toEqual([]);
        const columns =
          await tx`SELECT column_name, is_nullable FROM information_schema.columns WHERE table_schema = ${schema} AND table_name = 'tiered_entry'`;
        expect(
          Object.fromEntries(columns.map((column) => [column.column_name, column.is_nullable])),
        ).toEqual({
          tiered_entry_id: "NO",
          created_by: "NO",
          created_at: "NO",
          deleted_at: "YES",
          label: "NO",
          photo_url: "YES",
        });
        const unusedId = randomUUID();
        await tx`INSERT INTO tiered_entry (tiered_entry_id, created_by, label) VALUES (${unusedId}, ${userId}, 'Unused')`;
        const reusedId = rows[0]?.tiered_entry_id;
        expect(reusedId).toBeDefined();
        const later = new Date("2026-02-01T00:00:00Z");
        await tx`INSERT INTO tier (tier_id, tiered_entry_ids, created_at) VALUES (${randomUUID()}, ${[reusedId]}, ${later})`;
        await tx.unsafe(
          readFileSync(
            new URL(
              "../../../drizzle/20261129213506_tiered-entry-last-used-at/migration.sql",
              import.meta.url,
            ),
            "utf8",
          ),
        );
        const usedRows = await tx`SELECT tiered_entry_id, last_used_at FROM tiered_entry`;
        for (const row of usedRows) {
          expect(row.last_used_at).toEqual(
            row.tiered_entry_id === unusedId
              ? null
              : row.tiered_entry_id === reusedId
                ? later
                : timestamp,
          );
        }
        await tx.unsafe(`DROP SCHEMA ${schema} CASCADE`);
      });
      if (hasCreator) await migration;
      else await expect(migration).rejects.toThrow("expected one known creator");
    } finally {
      await connection.end();
    }
  },
);
