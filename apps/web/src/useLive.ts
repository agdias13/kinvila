import { useCallback, useEffect, useState } from "react";

/**
 * Keeps a value from the server fresh: loads it, reloads on a timer and when
 * `refresh` is called. A failed reload keeps the last good value.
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
    run();
    const timer = setInterval(run, everyMs);
    return () => {
      current = false;
      clearInterval(timer);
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
