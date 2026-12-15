import { useCallback, useEffect, useRef, useState } from "react";
import type { DayState } from "@kinvila/core";
import { api } from "./api.ts";

/** How often the dashboard refreshes by itself, so a wall display stays current. */
const REFRESH_MS = 60_000;

export interface Dashboard {
  state: DayState | null;
  error: string | null;
  /** Runs a change against the server, then reloads the day. */
  run: (change: () => Promise<unknown>) => Promise<boolean>;
  dismissError: () => void;
}

export function useDashboard(): Dashboard {
  const [state, setState] = useState<DayState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const next = await api.state();
      if (ticket === latest.current) {
        setState(next);
        setError(null);
      }
    } catch (e) {
      if (ticket === latest.current) setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void reload();
    const timer = setInterval(() => void reload(), REFRESH_MS);
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [reload]);

  const run = useCallback(
    async (change: () => Promise<unknown>) => {
      try {
        await change();
        await reload();
        return true;
      } catch (e) {
        setError((e as Error).message);
        return false;
      }
    },
    [reload],
  );

  return { state, error, run, dismissError: () => setError(null) };
}
