import type { ComponentProps } from "react";

export const inputClasses = "min-w-0 rounded-lg border border-gray-300 px-3 py-2";

export function TextInput({ type = "text", className = "", ...props }: ComponentProps<"input">) {
  return <input type={type} className={`${inputClasses} ${className}`} {...props} />;
}
