import { type ComponentPropsWithRef, createElement, type JSX } from "react";

const textTypes = {
  primary: "text-text-primary",
  secondary: "text-text-secondary",
  muted: "text-text-muted",
  placeholder: "text-text-placeholder",
  label: "text-text-label",
  brand: "text-brand",
  inverse: "text-surface",
  danger: "text-danger",
  dangerStrong: "text-danger-strong",
  dangerEmphasis: "text-danger-emphasis",
  success: "text-success-text",
  accent: "text-accent-text",
  gold: "text-medal-gold",
  silver: "text-medal-silver",
  bronze: "text-medal-bronze",
  inherit: "",
} as const;

export type TextType = keyof typeof textTypes;
type TextElement = keyof JSX.IntrinsicElements;
export type TextProps<T extends TextElement = "span"> = {
  as?: T;
  type?: TextType;
  /** Native input/button type; `type` selects the text's semantic color. */
  htmlType?: ComponentPropsWithRef<T> extends { type?: infer U } ? U : never;
} & Omit<ComponentPropsWithRef<T>, "as" | "type">;

/** Preserves native semantics and refs, including text in editable controls.
 * Typography utilities use the shared CSS token scale; nested text can inherit.
 */
export function Text<T extends TextElement = "span">({
  as,
  type = "primary",
  htmlType,
  className = "",
  ...props
}: TextProps<T>) {
  return createElement(as ?? "span", {
    ...props,
    ...(htmlType === undefined ? {} : { type: htmlType }),
    className: `ui-text ${textTypes[type]} ${className}`,
  });
}
