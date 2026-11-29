import type { ReactNode } from "react";
import { Text } from "@/components/Text";

export function Badge({ children }: { children: ReactNode }) {
  return (
    <Text
      as="span"
      type="secondary"
      className="shrink-0 rounded-full bg-surface-muted px-2.5 py-0.5 font-medium text-xs"
    >
      {children}
    </Text>
  );
}
