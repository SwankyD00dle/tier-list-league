import type { ComponentProps } from "react";
import { Text } from "@/components/Text";

export function Button({ type = "button", className = "", ...props }: ComponentProps<"button">) {
  return (
    <Text
      as="button"
      type="inverse"
      htmlType={type}
      className={`rounded-lg bg-brand px-4 py-2 font-medium disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
