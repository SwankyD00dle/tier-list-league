import type { ReactNode } from "react";

export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-0.5 font-medium text-gray-600 text-xs">
      {children}
    </span>
  );
}
