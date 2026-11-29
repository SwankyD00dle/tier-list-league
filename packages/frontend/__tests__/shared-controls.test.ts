// @vitest-environment jsdom
import "./dialog";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Modal } from "../components/Modal";
import { NumberInput } from "../components/NumberInput";

afterEach(cleanup);

describe("shared modal", () => {
  it("restores focus to its opener when unmounted", () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const view = render(
      createElement(
        Modal,
        { onClose: vi.fn() },
        createElement(Modal.Header, null, "Example"),
        createElement(Modal.Content, null, "Content"),
      ),
    );
    screen.getByRole("button", { name: "Close" }).focus();
    view.unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it("has an accessible title and supports close and Escape dismissal", () => {
    const onClose = vi.fn();
    render(
      createElement(
        Modal,
        { onClose },
        createElement(Modal.Header, null, "Example"),
        createElement(Modal.Content, null, "Content"),
      ),
    );
    const dialog = screen.getByRole("dialog", { name: "Example" });
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

function NumberControl() {
  const [value, setValue] = useState(3);
  return createElement(NumberInput, {
    label: "Rounds",
    value,
    min: 1,
    max: 99,
    onChange: setValue,
  });
}

describe("number input", () => {
  it("enforces integer bounds for typing and arrow controls", () => {
    render(createElement(NumberControl));
    const input = screen.getByRole("spinbutton", { name: "Rounds" });
    fireEvent.change(input, { target: { value: "150" } });
    expect(input).toHaveProperty("value", "99");
    expect(screen.getByRole("button", { name: "Increase rounds" })).toHaveProperty(
      "disabled",
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Decrease rounds" }));
    expect(input).toHaveProperty("value", "98");
    fireEvent.click(screen.getByRole("button", { name: "Increase rounds" }));
    expect(input).toHaveProperty("value", "99");
    fireEvent.change(input, { target: { value: "2.5" } });
    expect(input).toHaveProperty("value", "2");
    fireEvent.change(input, { target: { value: "-5" } });
    expect(input).toHaveProperty("value", "1");
    expect(screen.getByRole("button", { name: "Decrease rounds" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("disables typing and both arrows when disabled", () => {
    render(
      createElement(NumberInput, {
        label: "Rounds",
        value: 3,
        min: 1,
        max: 99,
        disabled: true,
        onChange: vi.fn(),
      }),
    );
    expect(screen.getByRole("spinbutton")).toHaveProperty("disabled", true);
    for (const button of screen.getAllByRole("button"))
      expect(button).toHaveProperty("disabled", true);
  });
});
