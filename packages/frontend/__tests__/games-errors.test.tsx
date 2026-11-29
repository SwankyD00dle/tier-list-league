// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../api/api";
import GamesPage from "../app/game/page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../api/api", () => ({ api: { me: vi.fn(), listGames: vi.fn() } }));
afterEach(cleanup);
it("offers retry instead of sign-in when session lookup is temporarily unavailable", async () => {
  vi.mocked(api.me)
    .mockResolvedValueOnce({ ok: false, status: 0, code: "NETWORK_FAILURE", message: "offline" })
    .mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, id: "user", name: "Alex", discordUserId: null, avatarUrl: null },
    });
  vi.mocked(api.listGames).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, games: [] },
  });
  render(<GamesPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "No games?" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Sign in" })).toBeNull();
});
