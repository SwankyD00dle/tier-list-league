import type { ComponentProps } from "react";

const variants = {
  primary: "bg-primary px-4 py-2 text-white",
  secondary: "border border-primary bg-transparent px-4 py-2 text-primary",
  tertiary: "bg-transparent text-primary underline underline-offset-2",
  // Compound controls supply their own layout, colors, and focus treatment.
  unstyled: "",
};

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof variants;
};

export function Button({
  type = "button",
  variant = "primary",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`cursor-pointer disabled:cursor-default ${variant === "unstyled" ? "" : "rounded-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
