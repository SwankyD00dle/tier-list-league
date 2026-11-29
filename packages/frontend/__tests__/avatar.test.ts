// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { Avatar } from "../app/game/Avatar";

afterEach(cleanup);
it("shows the Discord picture and handles a changed picture after a load failure", () => {
  const url = "https://cdn.discordapp.com/avatars/123/abc.webp";
  const { rerender } = render(createElement(Avatar, { name: "Ryan", url }));
  expect(screen.getByRole("img", { name: "Ryan" }).getAttribute("src")).toBe(url);
  fireEvent.error(screen.getByRole("img"));
  expect(screen.queryByRole("img")).toBeNull();
  rerender(createElement(Avatar, { name: "Ryan", url: `${url}?updated` }));
  expect(screen.getByRole("img").getAttribute("src")).toBe(`${url}?updated`);
});
it("does not generate an avatar for a user without a picture", () => {
  const { container } = render(createElement(Avatar, { name: "Ryan", url: null }));
  expect(container.innerHTML).toBe("");
});
