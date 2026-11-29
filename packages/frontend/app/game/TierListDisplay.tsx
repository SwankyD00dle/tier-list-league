import type { GetTierListResponse } from "@tier-list-league/api-schema";

export function TierListDisplay({
  entries,
}: {
  entries: GetTierListResponse["tierList"]["entries"];
}) {
  return (
    <dl className="overflow-hidden rounded-xl border border-gray-200" aria-label="Tier list">
      {entries.map(({ id, label: tier, data: items }) => (
        <div key={id} className="flex border-gray-200 border-b last:border-b-0">
          <dt className="flex w-24 shrink-0 items-center justify-center break-words text-center sm:w-32 bg-indigo-50 p-3 font-bold text-indigo-900">
            {tier}
          </dt>
          <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 p-3">
            {items.length ? (
              items.map((item, index) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: Read-only text can repeat and has no item identity.
                  key={`${index}-${item}`}
                  className="max-w-full break-words rounded-lg bg-gray-100 px-3 py-1"
                >
                  {item}
                </span>
              ))
            ) : (
              <span className="text-gray-400 text-sm">Empty</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
