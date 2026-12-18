import { useSyncExternalStore } from "react";

/**
 * How much the scene's weather and light effects cost this device.
 *
 * The full look blends several screen-wide layers and blurs moving shadows,
 * which a small computer cannot do sixty times a second: the family's walk
 * turns jerky. "Light" keeps the colors and the rain but drops what is
 * expensive. On "auto" the page watches how smoothly it is drawing and moves
 * to light by itself when it is not keeping up; it never moves back on its
 * own, so the look does not flicker between the two.
 */
export type EffectsChoice = "auto" | "full" | "light";

const CHOICE = "kinvila.effects";
const FOUND_SLOW = "kinvila.effects.slow";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Without storage the choice lasts as long as the page.
  }
}

const saved = read(CHOICE);
let choice: EffectsChoice = saved === "full" || saved === "light" ? saved : "auto";
/** What "auto" has found out about this device, remembered so the next visit starts right. */
let slow = read(FOUND_SLOW) === "1";

const watchers = new Set<() => void>();
const watch = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};
const changed = () => watchers.forEach((tell) => tell());

export function effectsChoice(): EffectsChoice {
  return choice;
}
export function chooseEffects(next: EffectsChoice): void {
  choice = next;
  write(CHOICE, next === "auto" ? null : next);
  // Choosing "auto" again is asking for a fresh look at what this device can do.
  if (next === "auto") {
    slow = false;
    write(FOUND_SLOW, null);
  }
  changed();
}

const light = () => choice === "light" || (choice === "auto" && slow);

/** Whether the scene should use its light effects on this device, right now. */
export function useLightEffects(): boolean {
  return useSyncExternalStore(watch, light);
}
export function useEffectsChoice(): EffectsChoice {
  return useSyncExternalStore(watch, effectsChoice);
}

/** Below this many frames a second, for two looks in a row, the device is not keeping up. */
const TOO_FEW = 30;
const LOOK_MS = 4000;

/**
 * Watches how many frames the page really draws. Call once; returns how to
 * stop. Time spent with the page hidden does not count, and neither does the
 * first look, while the page is still loading its pictures.
 */
export function watchFrames(): () => void {
  let frame = 0;
  let count = 0;
  let since = performance.now();
  let looks = 0;
  let lowInARow = 0;
  const reset = () => {
    count = 0;
    since = performance.now();
  };
  const tick = (now: number) => {
    count += 1;
    if (now - since >= LOOK_MS) {
      const perSecond = (count * 1000) / (now - since);
      looks += 1;
      if (looks > 1 && choice === "auto" && !slow) {
        lowInARow = perSecond < TOO_FEW ? lowInARow + 1 : 0;
        if (lowInARow >= 2) {
          slow = true;
          write(FOUND_SLOW, "1");
          changed();
        }
      }
      reset();
    }
    frame = requestAnimationFrame(tick);
  };
  const onVisible = () => {
    // A hidden page draws nothing; that is not slowness.
    lowInARow = 0;
    reset();
  };
  document.addEventListener("visibilitychange", onVisible);
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
