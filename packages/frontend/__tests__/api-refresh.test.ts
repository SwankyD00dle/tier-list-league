import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/api";

const unauthorized = () =>
  Response.json({ ok: false, code: "UNAUTHORIZED", message: "Session expired" }, { status: 401 });
const success = () => Response.json({ ok: true, games: [] });
afterEach(() => vi.unstubAllGlobals());
describe("session refresh", () => {
  it("coordinates concurrent 401s and retries each request once", async () => {
    let refreshed = false;
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/refresh")) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        refreshed = true;
        return Response.json({ ok: true });
      }
      return refreshed ? success() : unauthorized();
    });
    vi.stubGlobal("fetch", fetcher);
    const results = await Promise.all([api.listGames(), api.listGames(), api.listGames()]);
    expect(results.every((result) => result.ok)).toBe(true);
    expect(fetcher.mock.calls.filter(([url]) => url.endsWith("/refresh"))).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(7);
  });
  it("does not loop when a retried request is unauthorized", async () => {
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith("/refresh") ? Response.json({ ok: true }) : unauthorized(),
    );
    vi.stubGlobal("fetch", fetcher);
    expect(await api.listGames()).toMatchObject({ ok: false, status: 401 });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it("returns revoked sessions without retrying the action", async () => {
    const fetcher = vi.fn(async () => unauthorized());
    vi.stubGlobal("fetch", fetcher);
    expect(await api.listGames()).toMatchObject({ ok: false, status: 401 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("keeps refresh network failures recoverable and excludes sign-in", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/refresh")) throw new Error("offline");
      return unauthorized();
    });
    vi.stubGlobal("fetch", fetcher);
    expect(await api.listGames()).toMatchObject({ ok: false, status: 0 });
    fetcher.mockClear();
    expect(await api.signIn({ email: "a@example.com", password: "bad" })).toMatchObject({
      status: 401,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("retries the same mutation body after refresh", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(unauthorized());
    vi.stubGlobal("fetch", fetcher);
    await api.submitGuess("round", { userId: "user", data: "kept draft" });
    expect(fetcher.mock.calls[0]?.[1].body).toEqual(fetcher.mock.calls[2]?.[1].body);
  });
});
