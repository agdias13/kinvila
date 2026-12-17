import { useCallback, useEffect, useState } from "react";

/**
 * Keeps a value from the server fresh: loads it, reloads on a timer and when
 * `refresh` is called. A failed reload keeps the last good value. While the
 * page is hidden nothing is loaded; it catches up when the page is back.
 */
export function useLive<T>(load: () => Promise<T>, everyMs: number): { value: T | null; refresh: () => void } {
  const [value, setValue] = useState<T | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let current = true;
    const run = () => {
      load().then(
        (next) => {
          if (current) setValue(next);
        },
        () => undefined,
      );
    };
    let loadedAt = 0;
    const runIfSeen = () => {
      if (document.hidden) return;
      loadedAt = Date.now();
      run();
    };
    runIfSeen();
    const timer = setInterval(runIfSeen, everyMs);
    const onVisible = () => {
      if (!document.hidden && Date.now() - loadedAt >= everyMs) runIfSeen();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // `load` is expected to be stable; `tick` forces a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [everyMs, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  return { value, refresh };
}

/** The current time, re-read every minute. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
