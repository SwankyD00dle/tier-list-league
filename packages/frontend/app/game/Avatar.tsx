"use client";

import { useState } from "react";
import { Text } from "@/components/Text";

type AvatarProps = {
  name: string;
  url?: string | null;
  size?: "sm" | "md";
  showInitial?: boolean;
};

export function Avatar({ name, url, size = "md", showInitial = false }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || failedUrl === url) {
    return showInitial ? (
      <Text
        as="span"
        type="secondary"
        role="img"
        aria-label={name}
        title={name}
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-surface-muted ring-2 ring-surface ${size === "sm" ? "h-7 w-7" : "h-10 w-10"}`}
      >
        <Text as="span" type="inherit" aria-hidden="true">
          {name.trim().slice(0, 1).toUpperCase() || "?"}
        </Text>
      </Text>
    ) : null;
  }
  return (
    // biome-ignore lint/performance/noImgElement: Discord CDN supplies sized images, including animation.
    <img
      src={url}
      alt={name}
      title={name}
      width={size === "sm" ? 28 : 40}
      height={size === "sm" ? 28 : 40}
      className={`inline-block shrink-0 rounded-full object-cover ring-2 ring-surface ${size === "sm" ? "h-7 w-7" : "h-10 w-10"}`}
      onError={() => setFailedUrl(url)}
    />
  );
}
