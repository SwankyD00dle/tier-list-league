// @vitest-environment jsdom
import "./dialog";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type {
  GetGameResponse,
  GetRoundGuessesResponse,
  GetRoundResponse,
  RecordGameScoreResponse,
} from "@tier-list-league/api-schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/api";
import { RoundDetail } from "../app/game/RoundDetail";
import { TierListDisplay } from "../app/game/TierListDisplay";

vi.mock("../api/api", () => ({
  api: {
    getRound: vi.fn(),
    getRoundGuesses: vi.fn(),
    getTierList: vi.fn(),
    submitGuess: vi.fn(),
    recordGameScore: vi.fn(),
  },
}));
const game: GetGameResponse["game"] = {
  id: "game",
  name: "League",
  description: "",
  createdBy: "admin",
  participants: ["host", "player", "admin"],
  status: "active",
  pointsTarget: null,
  timeoutDays: 1,
  winnerIds: [],
  finishedAt: null,
  rounds: ["round"],
  roundCount: 1,
  createdAt: "",
  updatedAt: "",
};
const base: GetRoundResponse["round"] = {
  id: "round",
  game: "game",
  roundNumber: 1,
  hostedBy: "host",
  phase: "guessing",
  pendingGuessers: ["player", "admin"],
  topic: "Food",
  tierList: "list",
  guesses: [],
  winningGuess: null,
  honorableMentions: null,
  honorableMentionDetails: [],
  scoreDeltas: {},
  participantTierLists: [],
  createdAt: "",
  updatedAt: null,
  endsAt: null,
};
const guess = {
  id: "guess",
  createdBy: "player",
  data: "Pizza",
  round: "round",
  createdAt: "",
  updatedAt: "",
};
const failure = {
  ok: false as const,
  status: 409,
  code: "ROUND_PHASE",
  message: "Guessing closed",
};
let round: GetRoundResponse["round"];
let guesses: GetRoundGuessesResponse["guesses"];
const ok = <T,>(data: T) => ({
  ok: true as const,
  status: 200,
  data: { ok: true as const, ...data },
});
beforeEach(() => {
  vi.resetAllMocks();
  round = { ...base };
  guesses = [];
  vi.mocked(api.getRound).mockImplementation(async () => ok({ round }));
  vi.mocked(api.getRoundGuesses).mockImplementation(async () => ok({ guesses }));
  vi.mocked(api.getTierList).mockResolvedValue(
    ok({
      tierList: {
        id: "list",
        createdBy: "host",
        entries: tiers({ SS: ["Pizza"], S: [], A: [], B: [], C: [], D: [], E: [], F: [] }),
        createdAt: "",
        updatedAt: "",
      },
    }),
  );
});
afterEach(cleanup);
async function open(userId = "player", currentGame = game) {
  const onScored = vi.fn();
  const onRefresh = vi.fn();
  render(
    <RoundDetail
      roundId="round"
      game={currentGame}
      userId={userId}
      users={[]}
      name={(id) => id}
      onClose={vi.fn()}
      onRefresh={onRefresh}
      onScored={onScored}
    />,
  );
  await screen.findByRole("heading", { name: /^Round 1/ });
  return { onScored, onRefresh };
}
async function focus() {
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });
}
describe("round play", () => {
  it.each([
    ["host", "Your topic:"],
    ["player", "Your guess:"],
  ])("collapses and restores the scrolling field label for %s", async (user, labelText) => {
    await open(user);
    const input = screen.getByLabelText(labelText);
    const label = screen.getByText(labelText);
    const scroller = input.closest(".overflow-y-auto");
    expect(scroller).not.toBeNull();
    if (!scroller) throw new Error("Missing modal scroll container");
    expect(label.style.opacity).toBe("1");
    fireEvent.scroll(scroller, { target: { scrollTop: 96 } });
    expect(label.style.opacity).toBe("0");
    expect(label.style.transform).toBe("translateX(-100%)");
    expect(screen.getByLabelText(labelText)).toBe(input);
    fireEvent.scroll(scroller, { target: { scrollTop: 0 } });
    expect(label.style.opacity).toBe("1");
  });

  it("renders all tiers including empties and only offers eligible text guesses", async () => {
    await open();
    expect(screen.queryByText("Food")).toBeNull();
    expect(screen.getAllByText("Empty")).toHaveLength(7);
    expect(screen.getByText("SS")).toBeTruthy();
    expect(screen.getByText("F")).toBeTruthy();
    expect(screen.getByLabelText(/Your guess/).tagName).toBe("INPUT");
    expect(screen.queryByText("player, admin")).toBeNull();
    expect(screen.queryByRole("button", { name: "Finalize awards" })).toBeNull();
  });
  it.each(["host", "new-player"])("does not allow %s to guess", async (user) => {
    await open(user, { ...game, participants: [...game.participants, "new-player"] });
    const topic = screen.queryByLabelText("Your topic:");
    expect(!!topic).toBe(user === "host");
    if (user === "host") {
      expect(topic).toHaveProperty("type", "text");
      expect(topic).toHaveProperty("value", "●●●●");
      expect(topic).toHaveProperty("readOnly", true);
      fireEvent.click(screen.getByRole("button", { name: "Reveal topic" }));
      expect(topic).toHaveProperty("type", "text");
      expect(topic).toHaveProperty("value", "Food");
      fireEvent.click(screen.getByRole("button", { name: "Hide topic" }));
      expect(topic).toHaveProperty("value", "●●●●");
    } else {
      expect(screen.queryByRole("button", { name: "Reveal topic" })).toBeNull();
    }
    expect(screen.queryByRole("button", { name: "Submit guess" })).toBeNull();
  });
  it("loads an existing guess, preserves edits on refresh/failure, and replaces it", async () => {
    guesses = [guess];
    round.pendingGuessers = ["admin"];
    vi.mocked(api.submitGuess)
      .mockResolvedValueOnce({ ...failure, status: 500, message: "Offline" })
      .mockImplementation(async (_id, body) => {
        guesses = [{ ...guess, data: body.data }];
        return ok({ guess: { ...guess, data: body.data } });
      });
    await open();
    expect(screen.getByLabelText(/Your guess/)).toHaveProperty("value", "Pizza");
    fireEvent.change(screen.getByLabelText(/Your guess/), { target: { value: "Tacos" } });
    await focus();
    expect(screen.getByLabelText(/Your guess/)).toHaveProperty("value", "Tacos");
    fireEvent.click(screen.getByRole("button", { name: "Replace guess" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText(/Your guess/)).toHaveProperty("value", "Tacos");
    fireEvent.click(screen.getByRole("button", { name: "Replace guess" }));
    await waitFor(() => expect(api.submitGuess).toHaveBeenCalledTimes(2));
    expect(api.submitGuess).toHaveBeenLastCalledWith("round", { userId: "player", data: "Tacos" });
  });
  it("refreshes stale guess actions and removes the form when judging begins", async () => {
    vi.mocked(api.submitGuess).mockImplementation(async () => {
      round = { ...round, phase: "judging" };
      return failure;
    });
    const { onRefresh } = await open();
    fireEvent.change(screen.getByLabelText(/Your guess/), { target: { value: "Late" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit guess" }));
    await waitFor(() => expect(screen.queryByLabelText(/Your guess/)).toBeNull());
    expect(onRefresh).toHaveBeenCalled();
  });
  it("does not grant admin judging access", async () => {
    round.phase = "judging";
    await open("admin");
    expect(screen.queryByRole("button", { name: "Finalize awards" })).toBeNull();
  });
  it("records host awards once, including titles, and consumes progression", async () => {
    round.phase = "judging";
    guesses = [guess, { ...guess, id: "guess2", createdBy: "admin", data: "Cake" }];
    let resolve: (value: ReturnType<typeof ok<RecordGameScoreResponse>>) => void = () => {};
    vi.mocked(api.recordGameScore).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { onScored } = await open("host", {
      ...game,
      participants: [...game.participants, ...Array.from({ length: 7 }, (_, i) => `p${i}`)],
    });
    fireEvent.click(screen.getByRole("radio", { name: "player: Pizza" }));
    fireEvent.click(screen.getAllByRole("checkbox")[1] as HTMLElement);
    fireEvent.change(screen.getByLabelText("Mention title for admin"), {
      target: { value: "Best dessert" },
    });
    expect(screen.getAllByRole("checkbox")[0]).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Finalize awards" }));
    fireEvent.click(screen.getByRole("button", { name: "Recording awards…" }));
    expect(api.recordGameScore).toHaveBeenCalledOnce();
    expect(api.recordGameScore).toHaveBeenCalledWith("game", {
      round: {
        id: "round",
        hostedBy: "host",
        winningGuess: "guess",
        honorableMentions: [{ guessId: "guess2", title: "Best dessert" }],
      },
    });
    const result = {
      ok: true as const,
      game,
      nextRound: { ...base, id: "next", hostedBy: "player" },
      scores: {},
      round: { id: "round", winningGuess: "guess", honorableMentions: [], scoreDeltas: {} },
    };
    await act(async () => resolve(ok(result)));
    expect(onScored).toHaveBeenCalledWith(result);
  });
  it("hides round results and disables finished gameplay", async () => {
    round = {
      ...base,
      phase: "finalized",
      winningGuess: "guess",
      honorableMentionDetails: [{ guessId: "guess", title: "Wonderful" }],
      scoreDeltas: {
        player: {
          score: 4,
          entries: [
            { score: 3, reason: "Winner" },
            { score: 1, reason: "Wonderful" },
          ],
        },
      },
    };
    guesses = [guess];
    await open("player", { ...game, status: "finished" });
    expect(screen.queryByText("Winning guess")).toBeNull();
    expect(screen.queryByText("Wonderful")).toBeNull();
    expect(screen.queryByText(/player: \+4 points/)).toBeNull();
    expect(screen.getByLabelText("Your guess:")).toHaveProperty("readOnly", true);
    expect(
      screen.queryByRole("button", { name: /Submit guess|Finalize awards|Add your own/ }),
    ).toBeNull();
  });
  it("clears old associations when an empty expired round is reused", async () => {
    await open();
    fireEvent.change(screen.getByLabelText(/Your guess/), { target: { value: "Unsaved" } });
    round = {
      ...base,
      hostedBy: "player",
      phase: "awaiting_host",
      tierList: null,
      pendingGuessers: [],
    };
    await focus();
    expect(screen.getByText("No host tier list submitted yet.")).toBeTruthy();
    expect(screen.queryByLabelText(/Your guess/)).toBeNull();
    expect(screen.queryByText("Pizza")).toBeNull();
  });
  it("disables mutations after removed membership while preserving the last read", async () => {
    await open();
    vi.mocked(api.getRoundGuesses).mockResolvedValue({ ...failure, status: 403 });
    await focus();
    expect(screen.getByRole("alert").textContent).toContain("membership may have been removed");
    expect(screen.queryByRole("button", { name: "Submit guess" })).toBeNull();
  });
});

it("treats a passed deadline as a cutoff without advancing the phase locally", async () => {
  round.endsAt = "2000-01-01T00:00:00.000Z";
  await open();
  expect(screen.queryByRole("button", { name: "Submit guess" })).toBeNull();
  expect(screen.queryByText("Guessing open")).toBeNull();
  expect(screen.queryByText(/Guessing deadline|Deadline passed/)).toBeNull();
  expect(screen.queryByText("Waiting for guesses")).toBeNull();
});
it("keeps host award choices on recoverable errors and refreshes on stale responses", async () => {
  round.phase = "judging";
  guesses = [guess];
  vi.mocked(api.recordGameScore)
    .mockResolvedValueOnce({ ...failure, status: 500 })
    .mockImplementation(async () => {
      round = { ...round, phase: "finalized", winningGuess: guess.id };
      return failure;
    });
  const { onRefresh } = await open("host");
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "player: Pizza" }));
  fireEvent.click(screen.getByRole("button", { name: "Finalize awards" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("radio")).toHaveProperty("checked", true);
  fireEvent.click(screen.getByRole("button", { name: "Finalize awards" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Finalize awards" })).toBeNull());
  expect(screen.queryByRole("heading", { name: "Round results" })).toBeNull();
  expect(onRefresh).toHaveBeenCalledTimes(2);
});

it("clears personal guesses and drafts when the signed-in account changes", async () => {
  guesses = [guess];
  const props = {
    roundId: "round",
    game,
    users: [],
    name: (id: string) => id,
    onClose: vi.fn(),
    onRefresh: vi.fn(),
    onScored: vi.fn(),
  };
  const { rerender } = render(<RoundDetail {...props} userId="player" />);
  await screen.findByLabelText(/Your guess/);
  fireEvent.change(screen.getByLabelText(/Your guess/), { target: { value: "Private draft" } });
  guesses = [];
  rerender(<RoundDetail {...props} userId="admin" />);
  await waitFor(() => expect(screen.getByLabelText(/Your guess/)).toHaveProperty("value", ""));
  expect(screen.queryByText(/Private draft/)).toBeNull();
});

it("renders custom tier names without requiring default tiers", () => {
  render(<TierListDisplay entries={tiers({ Favorites: ["Pizza"], "No thanks": [] })} />);
  expect(screen.getByText("Favorites")).toBeTruthy();
  expect(screen.getByText("Pizza")).toBeTruthy();
  expect(screen.getByText("No thanks")).toBeTruthy();
  expect(screen.getAllByText("Empty")).toHaveLength(1);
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
