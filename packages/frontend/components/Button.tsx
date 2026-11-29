import type { ComponentProps } from "react";

export function Button({ type = "button", className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={`rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
