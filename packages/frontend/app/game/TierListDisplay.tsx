import type { GetTierListResponse } from "@tier-list-league/api-schema";
import { Text } from "@/components/Text";

export function TierListDisplay({
  entries,
}: {
  entries: GetTierListResponse["tierList"]["entries"];
}) {
  return (
    <dl className="overflow-hidden rounded-xl border border-border" aria-label="Tier list">
      {entries.map(({ id, label: tier, entries: items }) => (
        <div key={id} className="flex border-border border-b last:border-b-0">
          <Text
            as="dt"
            type="accent"
            className="flex w-24 shrink-0 items-center justify-center break-words text-center sm:w-32 bg-accent-surface p-3 font-bold"
          >
            {tier}
          </Text>
          <Text
            as="dd"
            type="inherit"
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2 p-3"
          >
            {items.length ? (
              items.map((item) => (
                <Text
                  as="span"
                  type="inherit"
                  key={item.id}
                  className="max-w-full break-words rounded-lg bg-surface-muted px-3 py-1"
                >
                  {item.label}
                </Text>
              ))
            ) : (
              <Text as="span" type="placeholder" className="text-sm">
                Empty
              </Text>
            )}
          </Text>
        </div>
      ))}
    </dl>
  );
}
