import { daysBetween } from "./dates.ts";
import type { IsoDate, Routine } from "./types.ts";

export const DEFAULT_PUNCHES_TO_COMPLETE = 10;
/** A card needs enough holes for the full energy bar it brings to mean something. */
export const MIN_PUNCHES_TO_COMPLETE = 5;
export const MAX_PUNCHES_TO_COMPLETE = 31;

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
  /** True when this punch filled the card: it fills the day's energy bar and a new card starts. */
  completedCard: boolean;
}

/** A routine can be punched once a day. */
export function punchedToday(routine: Routine, today: IsoDate): boolean {
  return routine.punchDates.at(-1) === today;
}

/** Punches today's hole. Call only when `punchedToday` is false. */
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
      ...(completedCard ? { completedDates: [...(routine.completedDates ?? []), today].slice(-PUNCH_DATES_KEPT) } : {}),
    },
  };
}

/**
 * Takes back today's punch. A punch that completed a card stays: the full bar
 * it brought, and a star from it, are never taken back. Returns `null` when there is nothing to undo.
 */
export function unpunch(routine: Routine, today: IsoDate): Routine | null {
  if (!punchedToday(routine, today) || routine.punches === 0) return null;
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
