"use client";

import { useState } from "react";

type AvatarProps = {
  name: string;
  url?: string | null;
  size?: "sm" | "md";
};

export function Avatar({ name, url, size = "md" }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || failedUrl === url) {
    return (
      <span
        role="img"
        aria-label={name}
        title={name}
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 ring-2 ring-white ${size === "sm" ? "h-7 w-7" : "h-10 w-10"}`}
      >
        <span aria-hidden="true">{name.trim().slice(0, 1).toUpperCase() || "?"}</span>
      </span>
    );
  }
  return (
    // biome-ignore lint/performance/noImgElement: Discord CDN supplies sized images, including animation.
    <img
      src={url}
      alt={name}
      title={name}
      width={size === "sm" ? 28 : 40}
      height={size === "sm" ? 28 : 40}
      className={`inline-block shrink-0 rounded-full object-cover ring-2 ring-white ${size === "sm" ? "h-7 w-7" : "h-10 w-10"}`}
      onError={() => setFailedUrl(url)}
    />
  );
}
