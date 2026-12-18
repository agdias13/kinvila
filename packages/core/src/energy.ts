import type { DayActivity, Effort } from "./types.ts";

export const ENERGY_MAX = 100;

export const ENERGY_GAIN = {
  todo: 25,
  chapter: 15,
  routinePunch: 20,
} as const;

export const EFFORT_ENERGY: Record<Effort, number> = {
  easy: 10,
  medium: 20,
  hard: 30,
};

/** The day starts at this hour, so late-night tasks still count for "today". */
export const DAY_RESET_HOUR = 6;

/**
 * Energy earned today, capped at ENERGY_MAX. A routine card completed today
 * fills the bar: it brings whatever was missing, so the day's star is the
 * most it can earn. One star a day is the most anyone earns, whatever they do.
 */
export function energyFor(activity: DayActivity): number {
  if ((activity.cardsCompleted ?? 0) > 0) return ENERGY_MAX;
  const raw =
    activity.todosDone * ENERGY_GAIN.todo +
    activity.chaptersRead * ENERGY_GAIN.chapter +
    activity.routinePunches * ENERGY_GAIN.routinePunch +
    activity.remindersDone.reduce((sum, e) => sum + EFFORT_ENERGY[e], 0);
  return Math.min(ENERGY_MAX, Math.max(0, raw));
}

/** A full bar earns the day's star. */
export function earnsStar(activity: DayActivity): boolean {
  return energyFor(activity) >= ENERGY_MAX;
}

/**
 * The dashboard day a wall-clock moment belongs to: before DAY_RESET_HOUR
 * it is still the previous day. Takes local date parts so the caller decides
 * the timezone.
 */
export function dashboardDay(local: {
  year: number;
  month: number;
  day: number;
  hour: number;
}): string {
  const d = new Date(Date.UTC(local.year, local.month - 1, local.day));
  if (local.hour < DAY_RESET_HOUR) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
