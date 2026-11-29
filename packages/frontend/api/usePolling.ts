"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiResult } from "./api";

type Failure = Extract<ApiResult<never>, { ok: false }>;

/** One request at a time; refresh during a request queues a fresh read and discards the old one. */
export function usePolling<T>(key: string, load: () => Promise<ApiResult<T>>) {
  const loader = useRef(load);
  loader.current = load;
  const [state, setState] = useState<{ key: string; data?: T; error?: Failure }>({ key });
  const refreshRef = useRef(() => {});
  const refresh = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    let disposed = false;
    let running = false;
    let queued = false;
    let timer: ReturnType<typeof setTimeout>;
    async function run() {
      clearTimeout(timer);
      if (running) {
        queued = true;
        return;
      }
      running = true;
      do {
        queued = false;
        const result = await loader.current();
        if (disposed) return;
        if (!queued)
          setState((previous) =>
            result.ok
              ? { key, data: result.data }
              : { key, data: previous.key === key ? previous.data : undefined, error: result },
          );
      } while (queued);
      running = false;
      timer = setTimeout(() => {
        if (document.visibilityState === "visible") void run();
        else timer = setTimeout(run, 15000);
      }, 15000);
    }
    const focus = () => {
      if (document.visibilityState === "visible") void run();
    };
    refreshRef.current = () => void run();
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    void run();
    return () => {
      disposed = true;
      clearTimeout(timer);
      refreshRef.current = () => {};
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [key]);

  const update = useCallback(
    (change: (data: T) => T) =>
      setState((previous) =>
        previous.key === key && previous.data
          ? { ...previous, data: change(previous.data) }
          : previous,
      ),
    [key],
  );
  return {
    update,
    data: state.key === key ? state.data : undefined,
    error: state.key === key ? state.error : undefined,
    refresh,
  };
}
