import { useSyncExternalStore } from "react";

/**
 * The panel a wide screen shows as soon as the dashboard opens: for a screen
 * that stays on in the kitchen, where nobody is there to tap a button. It is a
 * choice of each device, kept in the browser, and a phone ignores it: there a
 * panel would cover the scene.
 */
const KEY = "kinvila.startPanel";
/** From this width up there is room for a panel beside the scene. */
const WIDE = "(min-width: 768px)";

let choice: string | null = null;
try {
  choice = window.localStorage.getItem(KEY);
} catch {
  // Without storage there is no choice to remember.
}

const watchers = new Set<() => void>();
const watch = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};

/** The id of the chosen panel, or `null` for none. */
export function useStartPanel(): string | null {
  return useSyncExternalStore(watch, () => choice);
}

export function chooseStartPanel(next: string | null): void {
  choice = next;
  try {
    if (next === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, next);
  } catch {
    // Without storage the choice lasts as long as the page.
  }
  watchers.forEach((tell) => tell());
}

/** The panel to open now, as the page starts: the chosen one, on a screen wide enough for it. */
export function startPanelNow(): string | null {
  return choice !== null && window.matchMedia(WIDE).matches ? choice : null;
}
