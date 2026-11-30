// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { type EditableTier, TierListDisplay } from "../app/game/TierListDisplay";

const initial: EditableTier[] = [
  {
    id: "s",
    label: "S",
    entries: [{ id: "pizza", label: "Pizza", photoUrl: "https://example.com/pizza.png" }],
  },
  { id: "a", label: "A", entries: [] },
  { id: "b", label: "B", entries: [] },
];
function Editor({ disabled = false }: { disabled?: boolean }) {
  const [entries, setEntries] = useState(initial);
  return <TierListDisplay isEditable entries={entries} onChange={setEntries} disabled={disabled} />;
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("moves a tier with its items using the keyboard and announces its position", () => {
  render(<Editor />);
  const handle = screen.getByRole("button", { name: "Move S" });
  handle.focus();
  fireEvent.keyDown(handle, { key: "ArrowDown" });
  expect(screen.getByLabelText("Tier 2 name")).toHaveProperty("value", "S");
  expect(screen.getByLabelText("S tier")).toHaveProperty("value", "Pizza");
  expect(document.activeElement).toBe(handle);
  expect(screen.getByRole("status").textContent).toBe("S moved to position 2 of 3.");
  fireEvent.keyDown(handle, { key: "ArrowUp" });
  fireEvent.keyDown(handle, { key: "ArrowUp" });
  expect(screen.getByLabelText("Tier 1 name")).toHaveProperty("value", "S");
});

it("supports pointer drops, cancellation, and dropping outside the list", () => {
  vi.stubGlobal("PointerEvent", MouseEvent);
  render(<Editor />);
  const handle = screen.getByRole("button", { name: "Move S" });
  Object.defineProperty(handle, "setPointerCapture", { value: vi.fn() });
  const hit = vi.fn(() => screen.getByLabelText("Tier 3 name") as Element | null);
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: hit });
  fireEvent.pointerDown(handle, { button: 0 });
  fireEvent.pointerMove(handle, { clientX: 100, clientY: 200 });
  fireEvent.pointerCancel(handle);
  fireEvent.pointerUp(handle);
  expect(screen.getByLabelText("Tier 1 name")).toHaveProperty("value", "S");
  fireEvent.pointerDown(handle, { button: 0 });
  fireEvent.pointerMove(handle, { clientX: 100, clientY: 200 });
  fireEvent.pointerUp(handle, { clientX: 100, clientY: 200 });
  expect(screen.getByLabelText("Tier 3 name")).toHaveProperty("value", "S");
  expect(screen.getByLabelText("S tier")).toHaveProperty("value", "Pizza");
  hit.mockReturnValue(null);
  fireEvent.pointerDown(handle, { button: 0 });
  fireEvent.pointerUp(handle);
  expect(screen.getByLabelText("Tier 3 name")).toHaveProperty("value", "S");
});

it("allows editing empty tiers and preserves photo metadata while editing items", () => {
  const onChange = vi.fn();
  render(<TierListDisplay isEditable entries={initial} onChange={onChange} />);
  fireEvent.change(screen.getByLabelText("A tier"), { target: { value: "Tacos" } });
  expect(onChange.mock.lastCall?.[0][1].entries[0].label).toBe("Tacos");
  fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Cheese pizza" } });
  expect(onChange.mock.lastCall?.[0][0].entries[0]).toEqual({
    ...initial[0]?.entries[0],
    label: "Cheese pizza",
  });
});

it("prevents reordering while disabled and leaves the viewer read-only by default", () => {
  const { rerender } = render(<Editor disabled />);
  const handle = screen.getByRole("button", { name: "Move S" });
  expect(handle).toHaveProperty("disabled", true);
  fireEvent.keyDown(handle, { key: "ArrowDown" });
  expect(screen.getByLabelText("Tier 1 name")).toHaveProperty("value", "S");
  rerender(<TierListDisplay entries={initial} />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByText("Pizza")).toBeTruthy();
});

it("uses isEditable to toggle editing even when an onChange callback is supplied", () => {
  const onChange = vi.fn();
  const { rerender } = render(<TierListDisplay entries={initial} onChange={onChange} />);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button", { name: "Move S" })).toBeNull();
  rerender(<TierListDisplay isEditable entries={initial} onChange={onChange} />);
  expect(screen.getByLabelText("Tier 1 name")).toHaveProperty("value", "S");
  expect(screen.getByRole("button", { name: "Move S" })).toBeTruthy();
  rerender(<TierListDisplay isEditable={false} entries={initial} onChange={onChange} />);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByText("Pizza")).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
});
