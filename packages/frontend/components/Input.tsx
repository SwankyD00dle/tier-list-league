import type { ComponentProps } from "react";

type InputProps =
  | ({ as?: "input" } & ComponentProps<"input">)
  | ({ as: "textarea" } & ComponentProps<"textarea">)
  | ({ as: "select" } & ComponentProps<"select">);

export function Input({ className = "", ...props }: InputProps) {
  const classes = `min-w-0 rounded-lg border border-gray-300 px-3 py-2 ${className}`;
  if (props.as === "textarea") {
    const { as: Element, ...attributes } = props;
    return <Element className={classes} {...attributes} />;
  }
  if (props.as === "select") {
    const { as: Element, ...attributes } = props;
    return <Element className={classes} {...attributes} />;
  }
  const { as: Element = "input", ...attributes } = props;
  return <Element className={classes} {...attributes} />;
}
