import type { TieredEntry } from "../../../database/schema/tier-list";

export function serializeTieredEntry(entry: TieredEntry) {
  return {
    ...entry,
    createdAt: entry.createdAt.toISOString(),
    lastUsedAt: entry.lastUsedAt?.toISOString() ?? null,
    deletedAt: entry.deletedAt?.toISOString() ?? null,
  };
}
