"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Text } from "@/components/Text";

const units = [
  ["year", 365 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
  ["second", 1],
] as const;

export function formatRemainingTime(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const [unit, size] = units.find(([, size]) => seconds >= size) ?? units[5];
  const count = Math.floor(seconds / size);
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

export function DeadlineTimer({ endsAt, pending }: { endsAt: string; pending: boolean }) {
  const [now, setNow] = useState(Date.now);
  const deadline = Date.parse(endsAt);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 1000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  const remaining = formatRemainingTime(deadline - now);
  return (
    <Text
      as="time"
      type={pending ? "danger" : "muted"}
      role="timer"
      dateTime={endsAt}
      title={new Date(endsAt).toLocaleString(undefined, {
        dateStyle: "full",
        timeStyle: "long",
      })}
      aria-label={deadline <= now ? "Deadline reached" : `${remaining} remaining`}
      className="flex items-center gap-1.5 text-sm leading-body text-tabular"
    >
      <Icon name="clock" size={16} className="shrink-0" />
      {remaining}
    </Text>
  );
}
