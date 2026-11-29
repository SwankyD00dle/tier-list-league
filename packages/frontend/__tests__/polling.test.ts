// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ApiResult } from "../api/api";
import { usePolling } from "../api/usePolling";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const ok = (data: string): ApiResult<string> => ({ ok: true, status: 200, data });
it("polls, refreshes on focus, preserves data on failure, and cleans timers", async () => {
  vi.useFakeTimers();
  const load = vi.fn().mockResolvedValue(ok("first"));
  const { result, unmount } = renderHook(() => usePolling("game", load));
  await act(async () => {});
  expect(result.current.data).toBe("first");
  load.mockResolvedValue({ ok: false, status: 0, message: "offline", code: "NETWORK_FAILURE" });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15000);
  });
  expect(result.current.data).toBe("first");
  expect(result.current.error?.status).toBe(0);
  load.mockResolvedValue(ok("new"));
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });
  expect(result.current.data).toBe("new");
  unmount();
  const calls = load.mock.calls.length;
  await vi.advanceTimersByTimeAsync(45000);
  window.dispatchEvent(new Event("focus"));
  expect(load).toHaveBeenCalledTimes(calls);
});
it("queues refresh without overlapping and discards a stale response", async () => {
  let resolve: (result: ApiResult<string>) => void = () => {};
  const load = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    )
    .mockResolvedValue(ok("fresh"));
  const { result } = renderHook(() => usePolling("game", load));
  act(() => {
    result.current.refresh();
    result.current.refresh();
  });
  expect(load).toHaveBeenCalledTimes(1);
  await act(async () => resolve(ok("stale")));
  expect(load).toHaveBeenCalledTimes(2);
  expect(result.current.data).toBe("fresh");
});
it("ignores responses from an old game after navigation", async () => {
  let resolve: (result: ApiResult<string>) => void = () => {};
  const load = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    )
    .mockResolvedValue(ok("second"));
  const { result, rerender } = renderHook(({ id }) => usePolling(id, load), {
    initialProps: { id: "first" },
  });
  rerender({ id: "second" });
  await act(async () => {});
  await act(async () => resolve(ok("old")));
  expect(result.current.data).toBe("second");
});
