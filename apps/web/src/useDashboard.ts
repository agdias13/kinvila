import { useCallback, useEffect, useRef, useState } from "react";
import type { DayState } from "@kinvila/core";
import { api, onDayState, pace, watchChanges } from "./api.ts";

export interface Dashboard {
  state: DayState | null;
  error: string | null;
  /** Runs a change against the server, then reloads the day. */
  run: (change: () => Promise<unknown>) => Promise<boolean>;
  dismissError: () => void;
}

/**
 * The day, kept current so a wall display stays right by itself. It is
 * reloaded at once after every change made here and whenever the page comes
 * back into view. In between it is reloaded on a timer that slows down while
 * nothing changes, and stops while nobody can see the page. Where the server
 * can say when something changes, it is also reloaded the moment it does.
 */
export function useDashboard(): Dashboard {
  const [state, setState] = useState<DayState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  /** What the server last said, to tell news from more of the same. */
  const seen = useRef("");
  const wait = useRef(pace().day);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reload = useCallback(async (): Promise<void> => {
    const ticket = ++latest.current;
    clearTimeout(timer.current);
    let changed = true;
    try {
      const next = await api.state();
      if (ticket !== latest.current) return;
      const text = JSON.stringify(next);
      changed = text !== seen.current;
      seen.current = text;
      setState(next);
      setError(null);
    } catch (e) {
      if (ticket !== latest.current) return;
      setError((e as Error).message);
    }
    // News keeps the pace up; more of the same lets it drift toward the quiet pace.
    const { day, quietDay } = pace();
    wait.current = changed ? day : Math.min(Math.max(wait.current * 2, day), Math.max(quietDay, day));
    if (!document.hidden) timer.current = setTimeout(() => void reload(), wait.current);
  }, []);

  /** The day's state that came back with a change: shown at once, and any older look still on its way is dropped. */
  const heard = useRef(0);
  useEffect(() => {
    onDayState((next) => {
      latest.current++;
      heard.current++;
      seen.current = JSON.stringify(next);
      setState(next);
      setError(null);
      // Something just happened: keep looking often.
      wait.current = pace().day;
      clearTimeout(timer.current);
      if (!document.hidden) timer.current = setTimeout(() => void reload(), wait.current);
    });
    return () => onDayState(null);
  }, [reload]);

  /** Someone is here, or something just happened: look now, and keep looking often. */
  const lookNow = useCallback(() => {
    wait.current = pace().day;
    return reload();
  }, [reload]);

  useEffect(() => {
    void lookNow();
    const onVisible = () => {
      if (document.hidden) clearTimeout(timer.current);
      else void lookNow();
    };
    const onFocus = () => void lookNow();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      latest.current++;
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [lookNow]);

  // Told that something changed: look now. Coming back into view reloads anyway, so a hidden page waits for that.
  useEffect(
    () =>
      watchChanges(() => {
        if (!document.hidden) void lookNow();
      }),
    [lookNow],
  );

  const run = useCallback(
    async (change: () => Promise<unknown>) => {
      try {
        const before = heard.current;
        await change();
        // The change brought the day back with it; a server that does not send it is asked again.
        if (heard.current === before) await lookNow();
        return true;
      } catch (e) {
        setError((e as Error).message);
        return false;
      }
    },
    [lookNow],
  );

  return { state, error, run, dismissError: () => setError(null) };
}
