import type { ReactNode } from "react";
import { Text } from "@/components/Text";

export function CollapsingField({
  label,
  inputId,
  collapse,
  children,
  className = "",
}: {
  label: string;
  inputId: string;
  collapse: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`grid min-w-0 items-center ${className}`}
      style={{ gridTemplateColumns: `${(1 - collapse) * 6}rem minmax(0, 1fr)` }}
    >
      <div className="min-w-0 overflow-hidden">
        <Text
          as="label"
          type="inherit"
          htmlFor={inputId}
          className="block whitespace-nowrap motion-reduce:transform-none"
          style={{ transform: `translateX(-${collapse * 100}%)`, opacity: 1 - collapse }}
        >
          {label}
        </Text>
      </div>
      <div className="relative min-w-0">{children}</div>
    </div>
  );
}
