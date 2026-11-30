import type { ComponentProps } from "react";
import { Text } from "@/components/Text";
import { inputClasses } from "./TextInput";

export function TextArea({ className = "", ...props }: ComponentProps<"textarea">) {
  return (
    <Text as="textarea" type="inherit" className={`${inputClasses} ${className}`} {...props} />
  );
}
