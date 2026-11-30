// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DeadlineTimer, formatRemainingTime } from "../app/game/DeadlineTimer";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it.each([
  [0, "0 seconds"],
  [-1000, "0 seconds"],
  [1000, "1 second"],
  [59999, "59 seconds"],
  [60000, "1 minute"],
  [92 * 60000, "1 hour"],
  [25 * 3600000, "1 day"],
  [15 * 86400000, "2 weeks"],
  [400 * 86400000, "1 year"],
  [800 * 86400000, "2 years"],
])("formats %i milliseconds as %s", (duration, expected) => {
  expect(formatRemainingTime(duration)).toBe(expected);
});

it("ticks through a unit boundary and changes color when no longer pending", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-29T00:00:00Z"));
  const endsAt = "2026-11-29T00:01:00Z";
  const { rerender } = render(<DeadlineTimer endsAt={endsAt} pending />);
  expect(screen.getByText("1 minute").className).toContain("text-danger");
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("59 seconds")).toBeTruthy();
  rerender(<DeadlineTimer endsAt={endsAt} pending={false} />);
  expect(screen.getByText("59 seconds").className).toContain("text-text-muted");
  act(() => vi.advanceTimersByTime(60000));
  expect(screen.getByLabelText("Deadline reached").textContent).toBe("0 seconds");
});
