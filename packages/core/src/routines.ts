import { daysBetween } from "./dates.ts";
import type { IsoDate, Routine } from "./types.ts";

export const DEFAULT_PUNCHES_TO_COMPLETE = 10;

/** Only this many recent punch days are kept; enough for streaks and undo. */
const PUNCH_DATES_KEPT = 200;

export function newRoutine(
  fields: Pick<Routine, "id" | "text"> & Partial<Pick<Routine, "memberId" | "punchesToComplete">>,
): Routine {
  return {
    punchesToComplete: DEFAULT_PUNCHES_TO_COMPLETE,
    ...fields,
    punches: 0,
    cardsCompleted: 0,
    punchDates: [],
  };
}

export interface PunchResult {
  routine: Routine;
  /** True when this punch filled the card: it earns a star and a new card starts. */
  completedCard: boolean;
}

/** Punches one hole today. */
export function punch(routine: Routine, today: IsoDate): PunchResult {
  const punches = routine.punches + 1;
  const completedCard = punches >= routine.punchesToComplete;
  return {
    completedCard,
    routine: {
      ...routine,
      punches: completedCard ? 0 : punches,
      cardsCompleted: routine.cardsCompleted + (completedCard ? 1 : 0),
      punchDates: [...routine.punchDates, today].slice(-PUNCH_DATES_KEPT),
    },
  };
}

/** How many of today's punches can still be undone on the current card. */
export function undoablePunches(routine: Routine, today: IsoDate): number {
  let fromToday = 0;
  for (let i = routine.punchDates.length - 1; i >= 0 && routine.punchDates[i] === today; i--) fromToday++;
  return Math.min(fromToday, routine.punches);
}

/**
 * Takes back the last punch made today. A punch that completed a card stays:
 * the star it earned is never taken back. Returns `null` when there is
 * nothing to undo.
 */
export function unpunch(routine: Routine, today: IsoDate): Routine | null {
  if (undoablePunches(routine, today) === 0) return null;
  return { ...routine, punches: routine.punches - 1, punchDates: routine.punchDates.slice(0, -1) };
}

/** Days in a row with at least one punch, counting back from today or yesterday. */
export function streak(routine: Routine, today: IsoDate): number {
  const days = [...new Set(routine.punchDates)].sort();
  const last = days.at(-1);
  if (last === undefined || daysBetween(last, today) > 1) return 0;
  let run = 1;
  for (let i = days.length - 1; i > 0 && daysBetween(days[i - 1]!, days[i]!) === 1; i--) run++;
  return run;
}
