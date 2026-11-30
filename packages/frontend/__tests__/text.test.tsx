// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { Text } from "../components/Text";

afterEach(cleanup);

it("preserves heading semantics and accessible form labels", () => {
  render(
    <>
      <Text as="h2" type="primary">
        Settings
      </Text>
      <Text as="label" htmlFor="name" type="secondary">
        Name
      </Text>
      <Text as="input" id="name" htmlType="text" defaultValue="Ryan" />
    </>,
  );
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Settings");
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveProperty("value", "Ryan");
});

it("forwards refs and native button behavior without leaking the text type", () => {
  const ref = createRef<HTMLButtonElement>();
  const submit = vi.fn((event) => event.preventDefault());
  render(
    <form onSubmit={submit}>
      <Text as="button" ref={ref} htmlType="submit" type="secondary">
        Save
      </Text>
    </form>,
  );
  const button = screen.getByRole("button", { name: "Save" });
  expect(ref.current).toBe(button);
  expect(button.getAttribute("type")).toBe("submit");
  fireEvent.click(button);
  expect(submit).toHaveBeenCalledOnce();
});

it("keeps native select options and editable textarea content working", () => {
  render(
    <>
      <Text as="select" aria-label="Host" defaultValue="ryan">
        <Text as="option" value="ryan">
          Ryan
        </Text>
        <Text as="option" value="alex">
          Alex
        </Text>
      </Text>
      <Text as="textarea" aria-label="Description" defaultValue="First round" />
    </>,
  );
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "alex" } });
  expect(screen.getByRole("option", { name: "Alex" })).toHaveProperty("selected", true);
  const description = screen.getByRole("textbox", { name: "Description" });
  fireEvent.change(description, { target: { value: "Second round" } });
  expect(description).toHaveProperty("value", "Second round");
});
