import type { ComponentProps } from "react";
import { Text } from "@/components/Text";

export const inputClasses = "min-w-0 rounded-lg border border-border-strong px-3 py-2";

export function TextInput({ type = "text", className = "", ...props }: ComponentProps<"input">) {
  return (
    <Text
      as="input"
      type="inherit"
      htmlType={type}
      className={`${inputClasses} ${className}`}
      {...props}
    />
  );
}
