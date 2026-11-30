import type { ComponentProps } from "react";
import { Text, type TextType } from "@/components/Text";

const variants = {
  primary: "bg-brand px-4 py-2",
  secondary: "border border-brand bg-transparent px-4 py-2",
  tertiary: "bg-transparent underline underline-offset-2",
  // Compound controls supply their own layout, colors, and focus treatment.
  unstyled: "",
};

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof variants;
  textType?: TextType;
};

export function Button({
  type = "button",
  variant = "primary",
  textType = variant === "primary" ? "inverse" : variant === "unstyled" ? "inherit" : "brand",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <Text
      as="button"
      type={textType}
      htmlType={type}
      className={`cursor-pointer disabled:cursor-default ${variant === "unstyled" ? "" : "rounded-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50"} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
