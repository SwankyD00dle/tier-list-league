// @vitest-environment jsdom
import "./dialog";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/api";
import GameLobbyPage from "../app/game/[id]/page";
import { CreateGameModal } from "../app/game/CreateGameModal";
import { GameCard } from "../app/game/GameCard";

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "game-1" }) }));
vi.mock("../api/api", () => ({
  api: {
    me: vi.fn(),
    authMethods: vi.fn(),
    getGame: vi.fn(),
    getGameScores: vi.fn(),
    listUsers: vi.fn(),
    getUser: vi.fn(),
    getRound: vi.fn(),
    addParticipant: vi.fn(),
    removeParticipant: vi.fn(),
    createRound: vi.fn(),
    createGame: vi.fn(),
    updateRound: vi.fn(),
    submitTierList: vi.fn(),
  },
  apiUrl: (path: string) => path,
  routes: { discordAuth: "/api/auth/discord" },
}));

const admin = {
  id: "admin",
  name: "Alex",
  discordUserId: "1",
  avatarUrl: null,
  activeGames: [],
  createdAt: "2026-10-14T00:00:00.000Z",
};
const player = { ...admin, id: "player", name: "Sam" };
const game = {
  id: "game-1",
  name: "Friday league",
  description: "Our game",
  createdBy: admin.id,
  participants: [admin.id],
  status: "lobby" as const,
  pointsTarget: null,
  timeoutDays: 1,
  winnerIds: [],
  finishedAt: null,
  rounds: [],
  roundCount: 3,
  createdAt: admin.createdAt,
  updatedAt: admin.createdAt,
};
const failure = (status: number) => ({
  ok: false as const,
  status,
  code: "ERROR",
  message: "Request failed",
});
const round = {
  id: "round-1",
  game: game.id,
  phase: "awaiting_host" as const,
  pendingGuessers: [],
  roundNumber: 1,
  hostedBy: admin.id,
  topic: "Snacks",
  tierList: null,
  guesses: [],
  winningGuess: null,
  honorableMentions: null,
  honorableMentionDetails: [],
  scoreDeltas: {},
  participantTierLists: null,
  createdAt: admin.createdAt,
  updatedAt: null,
  endsAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.getGameScores).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, scores: {} },
  });
  vi.mocked(api.authMethods).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, emailPassword: true, discord: false },
  });
  vi.mocked(api.me).mockResolvedValue({ ok: true, status: 200, data: { ...admin, ok: true } });
  vi.mocked(api.getGame).mockResolvedValue({ ok: true, status: 200, data: { ok: true, game } });
  vi.mocked(api.listUsers).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, users: [admin, player] },
  });
  vi.mocked(api.getUser).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, user: admin },
  });
});
afterEach(cleanup);

async function renderLobby() {
  render(createElement(GameLobbyPage));
  await screen.findByRole("heading", { name: game.name });
  fireEvent.click(screen.getByRole("button", { name: /^Members/ }));
}

describe("game lobby", () => {
  it("loads members, adds a player, and refreshes membership", async () => {
    vi.mocked(api.addParticipant).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, gameId: game.id, participants: [admin.id, player.id] },
    });
    await renderLobby();
    expect(screen.getByText("Members (1)")).toBeTruthy();
    vi.mocked(api.getGame).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, game: { ...game, participants: [admin.id, player.id] } },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add member" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "sAM" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Sam" }));
    expect(await screen.findByRole("button", { name: "Members (2)" })).toBeTruthy();
    expect(api.addParticipant).toHaveBeenCalledWith(game.id, { userId: player.id });
    expect(await screen.findByRole("heading", { name: "Members (2)" })).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("filters eligible players and dismisses the dropdown", async () => {
    await renderLobby();
    const trigger = screen.getByRole("button", { name: "Add member" });
    expect(screen.queryByRole("searchbox")).toBeNull();
    fireEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
    expect(screen.queryByRole("button", { name: "Add Alex" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add player" })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "missing" } });
    expect(screen.getByText("No players found.")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Escape" });
    expect(screen.queryByRole("searchbox")).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add member" })),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add member" }));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("returns to members with Escape before closing the dropdown", async () => {
    await renderLobby();
    const members = screen.getByRole("button", { name: "Members (1)" });
    const add = screen.getByRole("button", { name: "Add member" });
    fireEvent.click(add);
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Escape" });
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(members.getAttribute("aria-expanded")).toBe("true");
    const restoredAdd = screen.getByRole("button", { name: "Add member" });
    await waitFor(() => expect(document.activeElement).toBe(restoredAdd));
    fireEvent.keyDown(restoredAdd, { key: "Escape" });
    expect(members.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(members);
  });

  it("returns from search using the back arrow in the same dropdown", async () => {
    await renderLobby();
    const panel = screen.getByRole("region", { name: "Members (1)" });
    fireEvent.click(screen.getByRole("button", { name: "Add member" }));
    expect(panel.contains(screen.getByRole("searchbox"))).toBe(true);
    expect(screen.queryByRole("heading", { name: "Members (1)" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to members" }));
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(panel.contains(screen.getByRole("heading", { name: "Members (1)" }))).toBe(true);
    expect(api.addParticipant).not.toHaveBeenCalled();
  });

  it("keeps the player available after an add failure", async () => {
    vi.mocked(api.addParticipant).mockResolvedValue(failure(500));
    await renderLobby();
    fireEvent.click(screen.getByRole("button", { name: "Add member" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Sam" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Add Sam" })).toHaveProperty("disabled", false);
  });

  it("removes another member and refreshes the lobby", async () => {
    vi.mocked(api.getGame).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ok: true, game: { ...game, participants: [admin.id, player.id] } },
    });
    vi.mocked(api.removeParticipant).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, gameId: game.id, participants: [admin.id] },
    });
    await renderLobby();
    expect(screen.queryByRole("button", { name: "Remove Alex" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove Sam" }));
    expect(await screen.findByRole("button", { name: "Members (1)" })).toBeTruthy();
    expect(api.removeParticipant).toHaveBeenCalledWith(game.id, player.id);
  });

  it("starts the first round without a topic using the default admin host", async () => {
    vi.mocked(api.createRound).mockResolvedValue({
      ok: true,
      status: 201,
      data: { ok: true, round },
    });
    vi.mocked(api.getRound).mockResolvedValue({ ok: true, status: 200, data: { ok: true, round } });
    await renderLobby();
    vi.mocked(api.getGame).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, game: { ...game, rounds: [round.id] } },
    });
    expect(screen.queryByLabelText("Topic")).toBeNull();
    expect(screen.getByLabelText("Host")).toHaveProperty("value", admin.id);
    fireEvent.click(screen.getByRole("button", { name: "Start first round" }));
    expect(await screen.findByRole("heading", { name: /^Round 1 · Host:/ })).toBeTruthy();
    expect(screen.queryByText(/Snacks/)).toBeNull();
    expect(api.createRound).toHaveBeenCalledWith(game.id, {
      hostedBy: admin.id,
      expectedRoundCount: 0,
    });
    expect(screen.queryByRole("button", { name: "Start first round" })).toBeNull();
  });

  it("shows mutation errors and preserves the form for retry", async () => {
    vi.mocked(api.createRound).mockResolvedValue(failure(500));
    await renderLobby();
    fireEvent.change(screen.getByLabelText("Host"), { target: { value: admin.id } });
    fireEvent.click(screen.getByRole("button", { name: "Start first round" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Request failed");
    expect(screen.getByLabelText("Host")).toHaveProperty("value", admin.id);
    expect(screen.getByRole("button", { name: "Start first round" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("hides admin controls from participants and only loads member names", async () => {
    vi.mocked(api.me).mockResolvedValue({ ok: true, status: 200, data: { ...player, ok: true } });
    await renderLobby();
    expect(api.listUsers).not.toHaveBeenCalled();
    expect(api.getUser).toHaveBeenCalledWith(admin.id);
    expect(screen.queryByRole("button", { name: "Add member" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
    expect(
      screen.getByText("No rounds yet. Waiting for the admin to start the game."),
    ).toBeTruthy();
  });

  it("loads historical host names for a remaining member", async () => {
    const formerHost = { ...admin, id: "former-host", name: "Taylor" };
    vi.mocked(api.me).mockResolvedValue({ ok: true, status: 200, data: { ...player, ok: true } });
    vi.mocked(api.getGame).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        game: { ...game, participants: [admin.id, player.id], rounds: [round.id] },
      },
    });
    vi.mocked(api.getRound).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        round: { ...round, hostedBy: formerHost.id, phase: "finalized", winningGuess: "winner" },
      },
    });
    vi.mocked(api.getUser).mockImplementation(async (id) => ({
      ok: true,
      status: 200,
      data: { ok: true, user: id === admin.id ? admin : id === player.id ? player : formerHost },
    }));
    await renderLobby();
    expect(
      screen.getByRole("heading", { name: "Round 1 · Host: Taylor · Finalized" }),
    ).toBeTruthy();
    expect(api.getUser).toHaveBeenCalledTimes(3);
    expect(api.getUser).toHaveBeenCalledWith(formerHost.id);
    expect(api.listUsers).not.toHaveBeenCalled();
  });

  it.each([null, "winner"])(
    "only protects hosts of unfinished rounds (%s)",
    async (winningGuess) => {
      vi.mocked(api.getGame).mockResolvedValue({
        ok: true,
        status: 200,
        data: {
          ok: true,
          game: { ...game, participants: [admin.id, player.id], rounds: [round.id] },
        },
      });
      vi.mocked(api.getRound).mockResolvedValue({
        ok: true,
        status: 200,
        data: { ok: true, round: { ...round, hostedBy: player.id, winningGuess } },
      });
      await renderLobby();
      expect(screen.getByRole("button", { name: "Remove Sam" })).toHaveProperty(
        "disabled",
        winningGuess === null,
      );
    },
  );

  it("shows a conflict from a stale first-round form", async () => {
    vi.mocked(api.createRound).mockResolvedValue({
      ok: false,
      status: 409,
      code: "ROUND_COUNT_CHANGED",
      message: "The game has already advanced. Reload the lobby to see its rounds.",
    });
    await renderLobby();
    fireEvent.change(screen.getByLabelText("Host"), { target: { value: admin.id } });
    fireEvent.click(screen.getByRole("button", { name: "Start first round" }));
    expect((await screen.findByRole("alert")).textContent).toContain("already advanced");
  });

  it.each([401, 403, 404])("handles game read status %i", async (status) => {
    vi.mocked(api.getGame).mockResolvedValue(failure(status));
    render(createElement(GameLobbyPage));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      status === 401 ? "Log in" : status === 403 ? "access" : "not found",
    );
    expect(api.listUsers).not.toHaveBeenCalled();
  });

  it("retries a failed load", async () => {
    vi.mocked(api.getGame).mockResolvedValueOnce(failure(500));
    render(createElement(GameLobbyPage));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: game.name })).toBeTruthy();
  });

  it("does not render incomplete round data as an empty game", async () => {
    vi.mocked(api.getGame).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, game: { ...game, rounds: [round.id] } },
    });
    vi.mocked(api.getRound).mockResolvedValue(failure(500));
    render(createElement(GameLobbyPage));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start first round" })).toBeNull();
  });

  it("links a game card to its lobby", () => {
    render(createElement(GameCard, { game, currentUserId: admin.id, usersById: new Map() }));
    expect(screen.getByRole("link", { name: game.name }).getAttribute("href")).toBe("/game/game-1");
  });

  it("passes the created game ID to the navigation callback", async () => {
    vi.mocked(api.createGame).mockResolvedValue({
      ok: true,
      status: 201,
      data: { ok: true, game },
    });
    const onCreated = vi.fn();
    render(createElement(CreateGameModal, { onClose: vi.fn(), onCreated }));
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: game.name },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create game" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(game.id));
  });
});

describe("host submission access", () => {
  it("lets a non-admin host open the form", async () => {
    vi.mocked(api.me).mockResolvedValue({ ok: true, status: 200, data: { ...player, ok: true } });
    vi.mocked(api.getGame).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        game: {
          ...game,
          status: "active",
          participants: [admin.id, player.id],
          rounds: [round.id],
        },
      },
    });
    vi.mocked(api.getRound).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, round: { ...round, hostedBy: player.id } },
    });
    await renderLobby();
    fireEvent.click(screen.getByRole("button", { name: "Submit tier list" }));
    expect(screen.getByRole("dialog", { name: "Submit Tier List" })).toBeTruthy();
  });

  it.each([
    ["admin", "awaiting_host", "active", true],
    ["player", "awaiting_host", "active", false],
    ["admin", "guessing", "active", false],
    ["admin", "judging", "active", false],
    ["admin", "finalized", "finished", false],
  ] as const)("shows the action for %s in %s / %s", async (hostedBy, phase, status, visible) => {
    vi.mocked(api.getGame).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        game: { ...game, status, participants: [admin.id, player.id], rounds: [round.id] },
      },
    });
    vi.mocked(api.getRound).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, round: { ...round, hostedBy, phase } },
    });
    await renderLobby();
    expect(Boolean(screen.queryByRole("button", { name: "Submit tier list" }))).toBe(visible);
  });

  it("refreshes the round after the host submits", async () => {
    vi.mocked(api.getGame).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, game: { ...game, status: "active", rounds: [round.id] } },
    });
    vi.mocked(api.getRound)
      .mockResolvedValueOnce({ ok: true, status: 200, data: { ok: true, round } })
      .mockResolvedValue({
        ok: true,
        status: 200,
        data: { ok: true, round: { ...round, phase: "guessing" } },
      });
    vi.mocked(api.submitTierList).mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        ok: true,
        role: "host",
        tierList: {
          id: "list",
          createdBy: admin.id,
          entries: tiers({ S: ["Pizza"], A: [], B: [], C: [], D: [], F: [] }),
          createdAt: admin.createdAt,
          updatedAt: admin.createdAt,
        },
      },
    });
    await renderLobby();
    fireEvent.click(screen.getByRole("button", { name: "Submit tier list" }));
    fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Pizza" } });
    fireEvent.submit(screen.getByRole("dialog").querySelector("form") as HTMLFormElement);
    await screen.findByText(/Guessing open/);
    expect(api.submitTierList).toHaveBeenCalledWith(round.id, {
      userId: admin.id,
      entries: tiers({ S: ["Pizza"], A: [], B: [], C: [], D: [], F: [] }).map(
        ({ label, entries }) => ({
          label,
          entries: entries.map(({ label, photoUrl }) => ({ label, photoUrl })),
        }),
      ),
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Submit tier list" })).toBeNull();
  });
});

it("shows joint winners and zero-score players in finished games without admin mutations", async () => {
  vi.mocked(api.getGame).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      ok: true,
      game: {
        ...game,
        status: "finished",
        participants: [admin.id, player.id],
        winnerIds: [admin.id, player.id],
        finishedAt: admin.createdAt,
      },
    },
  });
  await renderLobby();
  expect(screen.getByRole("heading", { name: "Joint winners: Alex, Sam" })).toBeTruthy();
  expect(screen.queryByText("0")).toBeNull();
  expect(screen.queryByRole("button", { name: "Add member" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Edit game settings" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Start first round" })).toBeNull();
});
it("creates points-target games with a configurable guessing window", async () => {
  vi.mocked(api.createGame).mockResolvedValue({ ok: true, status: 201, data: { ok: true, game } });
  render(createElement(CreateGameModal, { onClose: vi.fn(), onCreated: vi.fn() }));
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Points league" } });
  fireEvent.change(screen.getByLabelText("Game mode"), { target: { value: "points" } });
  fireEvent.change(screen.getByLabelText("Points target"), { target: { value: "9" } });
  fireEvent.change(screen.getByLabelText("Guessing window (days)"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Create game" }));
  await waitFor(() =>
    expect(api.createGame).toHaveBeenCalledWith({
      name: "Points league",
      description: "",
      roundCount: 3,
      pointsTarget: 9,
      timeoutDays: 3,
    }),
  );
});

it("preserves the open host draft through a failed background refresh", async () => {
  vi.mocked(api.getGame).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, game: { ...game, status: "active", rounds: [round.id] } },
  });
  vi.mocked(api.getRound).mockResolvedValue({ ok: true, status: 200, data: { ok: true, round } });
  await renderLobby();
  fireEvent.click(screen.getByRole("button", { name: "Submit tier list" }));
  fireEvent.change(screen.getByLabelText("S tier"), { target: { value: "Keep this draft" } });
  vi.mocked(api.getGame).mockResolvedValueOnce(failure(500));
  fireEvent(window, new Event("focus"));
  await screen.findByRole("alert");
  expect(screen.getByLabelText("S tier")).toHaveProperty("value", "Keep this draft");
  fireEvent(window, new Event("focus"));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(screen.getByLabelText("S tier")).toHaveProperty("value", "Keep this draft");
});

it("ranks active members by score, shows points, and prevents removal", async () => {
  vi.mocked(api.getGame).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, game: { ...game, status: "active", participants: [admin.id, player.id] } },
  });
  vi.mocked(api.getGameScores).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, scores: { [player.id]: { total: 5, rounds: {} } } },
  });
  await renderLobby();
  const sam = screen.getByText("Sam").closest("li");
  const alex = screen.getByText("Alex").closest("li");
  expect(sam?.lastElementChild?.textContent).toBe("5");
  expect(screen.queryByText("0")).toBeNull();
  expect(sam?.nextElementSibling).toBe(alex);
  expect(screen.queryByText(/\(You\)/)).toBeNull();
  expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
  expect(screen.queryByRole("region", { name: "Leaderboard" })).toBeNull();
});

it("does not show points before the game starts", async () => {
  await renderLobby();
  expect(screen.queryByText("0")).toBeNull();
});

it.each([
  ["awaiting_host", "Alex"],
  ["guessing", "Sam"],
  ["judging", "Alex"],
] as const)("shows who must act during %s", async (phase, expected) => {
  vi.mocked(api.getGame).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      ok: true,
      game: { ...game, status: "active", participants: [admin.id, player.id], rounds: [round.id] },
    },
  });
  vi.mocked(api.getRound).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      ok: true,
      round: { ...round, phase, hostedBy: admin.id, pendingGuessers: [player.id] },
    },
  });
  await renderLobby();
  expect(screen.getByTitle(`Waiting on: ${expected}`)).toBeTruthy();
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
