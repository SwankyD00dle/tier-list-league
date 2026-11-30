// @vitest-environment jsdom
import "./dialog";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { GetRoundResponse } from "@tier-list-league/api-schema";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/api";
import { HostSubmissionModal } from "../app/game/HostSubmissionModal";

vi.mock("../api/api", () => ({ api: { updateRound: vi.fn(), submitTierList: vi.fn() } }));
const round = { id: "round", topic: "Snacks" } as GetRoundResponse["round"];
const success = { ok: true as const, status: 200, data: { ok: true as const, round } };
const failure = {
  ok: false as const,
  status: 409,
  code: "ROUND_STARTED",
  message: "The round has already started",
};
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

function open() {
  const onClose = vi.fn();
  const onSubmitted = vi.fn();
  render(createElement(HostSubmissionModal, { round, userId: "host", onClose, onSubmitted }));
  return { onClose, onSubmitted };
}
function submit() {
  fireEvent.submit(screen.getByRole("dialog").querySelector("form") as HTMLFormElement);
}

describe("host tier list", () => {
  it("requires a topic and at least one item", () => {
    open();
    expect(screen.getByRole("button", { name: "Submit tier list" })).toHaveProperty(
      "disabled",
      true,
    );
    fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Pizza" } });
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: " " } });
    submit();
    expect(api.submitTierList).not.toHaveBeenCalled();
  });

  it("saves the topic before submitting trimmed items and empty tiers", async () => {
    vi.mocked(api.updateRound).mockResolvedValue(success);
    vi.mocked(api.submitTierList).mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        ok: true,
        role: "host",
        tierList: {
          id: "list",
          createdBy: "host",
          entries: tiers({ S: ["Pizza", "Tacos"], A: [], B: [], C: [], D: [], F: [] }),
          createdAt: "",
          updatedAt: "",
        },
      },
    });
    const { onSubmitted } = open();
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: " Food " } });
    fireEvent.change(screen.getByLabelText("S tier"), {
      target: { value: " Pizza " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add S tier item" }));
    fireEvent.change(screen.getByLabelText("S tier item 2"), { target: { value: " Tacos " } });
    fireEvent.click(screen.getByRole("button", { name: "Add S tier item" }));
    submit();
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledOnce());
    expect(api.updateRound).toHaveBeenCalledWith("round", { topic: "Food" });
    expect(api.submitTierList).toHaveBeenCalledWith("round", {
      userId: "host",
      entries: tiers({ S: ["Pizza", "Tacos"], A: [], B: [], C: [], D: [], F: [] }).map(
        ({ label, entries }) => ({
          label,
          entries: entries.map(({ label, photoUrl }) => ({ label, photoUrl })),
        }),
      ),
    });
    expect(vi.mocked(api.updateRound).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(api.submitTierList).mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("removes non-final items while keeping the last input and its add control", () => {
    open();
    expect(screen.queryByRole("button", { name: "Remove S tier item 1" })).toBeNull();
    fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Pizza" } });
    fireEvent.click(screen.getByRole("button", { name: "Add S tier item" }));
    fireEvent.change(screen.getByLabelText("S tier item 2"), { target: { value: "Tacos" } });
    fireEvent.click(screen.getByRole("button", { name: "Add S tier item" }));
    fireEvent.change(screen.getByLabelText("S tier item 3"), { target: { value: "Chips" } });
    const finalInput = screen.getByLabelText("S tier item 3");
    expect(screen.queryByRole("button", { name: "Remove S tier item 3" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove S tier item 2" }));
    expect(screen.getByLabelText("S tier")).toHaveProperty("value", "Pizza");
    expect(screen.getByLabelText("S tier item 2")).toBe(finalInput);
    expect(finalInput).toHaveProperty("value", "Chips");
    fireEvent.click(screen.getByRole("button", { name: "Remove S tier item 1" }));
    expect(screen.getByLabelText("S tier")).toBe(finalInput);
    expect(screen.queryByRole("button", { name: /^Remove S/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Add S tier item" })).toBeTruthy();
  });

  it("keeps input on submission errors and skips unchanged topics", async () => {
    vi.mocked(api.submitTierList).mockResolvedValue(failure);
    const { onSubmitted } = open();
    fireEvent.change(screen.getByLabelText("A tier"), { target: { value: "Chips" } });
    submit();
    await screen.findByRole("alert");
    expect(screen.getByLabelText("A tier")).toHaveProperty("value", "Chips");
    expect(api.updateRound).not.toHaveBeenCalled();
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Submit tier list" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("does not submit the tier list if updating the topic fails", async () => {
    vi.mocked(api.updateRound).mockResolvedValue(failure);
    open();
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "Food" } });
    fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Chips" } });
    submit();
    await screen.findByRole("alert");
    expect(api.submitTierList).not.toHaveBeenCalled();
  });

  it("blocks repeated submissions and dismissal while saving", async () => {
    let resolve: (value: typeof failure) => void = () => {};
    vi.mocked(api.submitTierList).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { onClose } = open();
    fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Chips" } });
    submit();
    submit();
    fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    expect(api.submitTierList).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Close" })).toHaveProperty("disabled", true);
    resolve(failure);
    await screen.findByRole("alert");
  });
});

it("preserves existing custom tiers when submitting again", async () => {
  vi.mocked(api.submitTierList).mockResolvedValue(failure);
  const initialData = tiers({ Favorites: ["Pizza"], "No thanks": [], SS: ["Tacos"] });
  render(
    createElement(HostSubmissionModal, {
      round,
      userId: "host",
      initialData,
      onClose: vi.fn(),
      onSubmitted: vi.fn(),
    }),
  );
  expect(screen.getByLabelText("Favorites tier")).toHaveProperty("value", "Pizza");
  expect(screen.queryByLabelText("S tier")).toBeNull();
  submit();
  await screen.findByRole("alert");
  expect(api.submitTierList).toHaveBeenCalledWith("round", {
    userId: "host",
    entries: initialData.map(({ label, entries }) => ({
      label,
      entries: entries.map(({ label, photoUrl }) => ({ label, photoUrl })),
    })),
  });
});

it("renames a tier without losing focus or its items", async () => {
  vi.mocked(api.submitTierList).mockResolvedValue(failure);
  open();
  fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Pizza" } });
  const name = screen.getByLabelText("Tier 1 name");
  name.focus();
  fireEvent.change(name, { target: { value: "Favorites" } });
  expect(document.activeElement).toBe(name);
  expect(screen.getByLabelText("Favorites tier")).toHaveProperty("value", "Pizza");
  submit();
  await screen.findByRole("alert");
  expect(api.submitTierList).toHaveBeenCalledWith("round", {
    userId: "host",
    entries: tiers({ Favorites: ["Pizza"], A: [], B: [], C: [], D: [], F: [] }).map(
      ({ label, entries }) => ({
        label,
        entries: entries.map(({ label, photoUrl }) => ({ label, photoUrl })),
      }),
    ),
  });
  expect(name).toHaveProperty("value", "Favorites");
});

it.each([" ", " A "])("blocks invalid tier name %j without dropping items", (value) => {
  open();
  fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Pizza" } });
  fireEvent.change(screen.getByLabelText("Tier 1 name"), { target: { value } });
  expect(screen.getByRole("button", { name: "Submit tier list" })).toHaveProperty("disabled", true);
  submit();
  expect(api.submitTierList).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Tier 1 name"), { target: { value: "Favorites" } });
  expect(screen.getByLabelText("Favorites tier")).toHaveProperty("value", "Pizza");
  expect(screen.queryByRole("alert")).toBeNull();
});

function tiers(data: Record<string, string[]>) {
  return Object.entries(data).map(([label, items], index) => ({
    id: `tier-${index}`,
    label,
    entries: items.map((label, itemIndex) => ({
      id: `item-${index}-${itemIndex}`,
      label,
      photoUrl: null,
      createdBy: "host",
      lastUsedAt: null,
      createdAt: "2026-11-28T00:00:00.000Z",
      deletedAt: null,
    })),
    createdAt: "2026-11-28T00:00:00.000Z",
    updatedAt: "2026-11-28T00:00:00.000Z",
    deletedAt: null,
  }));
}

it("preserves an existing photo URL while editing an item's label", async () => {
  vi.mocked(api.submitTierList).mockResolvedValue(failure);
  render(
    createElement(HostSubmissionModal, {
      round,
      userId: "host",
      onClose: vi.fn(),
      onSubmitted: vi.fn(),
      initialData: [
        { label: "S", entries: [{ label: "Pizza", photoUrl: "https://example.com/pizza.jpg" }] },
      ],
    }),
  );
  fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Cheese pizza" } });
  submit();
  await screen.findByRole("alert");
  expect(api.submitTierList).toHaveBeenCalledWith("round", {
    userId: "host",
    entries: [
      {
        label: "S",
        entries: [{ label: "Cheese pizza", photoUrl: "https://example.com/pizza.jpg" }],
      },
    ],
  });
});

it("submits the reordered tiers with their items and preserves order after a failed save", async () => {
  vi.mocked(api.submitTierList).mockResolvedValue(failure);
  open();
  fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Pizza" } });
  fireEvent.keyDown(screen.getByRole("button", { name: "Move S" }), { key: "ArrowDown" });
  submit();
  await screen.findByRole("alert");
  expect(api.submitTierList).toHaveBeenCalledWith("round", {
    userId: "host",
    entries: [
      { label: "A", entries: [] },
      { label: "S", entries: [{ label: "Pizza", photoUrl: null }] },
      ...["B", "C", "D", "F"].map((label) => ({ label, entries: [] })),
    ],
  });
  expect(screen.getByLabelText("Tier 2 name")).toHaveProperty("value", "S");
  expect(screen.getByLabelText("S tier")).toHaveProperty("value", "Pizza");
});
