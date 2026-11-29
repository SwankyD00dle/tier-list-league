import type { ComponentProps } from "react";
import { inputClasses } from "./TextInput";

export function TextArea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea className={`${inputClasses} ${className}`} {...props} />;
}
