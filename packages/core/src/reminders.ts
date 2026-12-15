import { daysBetween } from "./dates.ts";
import type { IsoDate, Reminder } from "./types.ts";

/** Whether a reminder should show up today. */
export function isDue(reminder: Reminder, today: IsoDate): boolean {
  if (reminder.dueOn !== undefined) return reminder.dueOn <= today;
  if (reminder.everyDays === undefined || reminder.lastCompleted === undefined) return true;
  return daysBetween(reminder.lastCompleted, today) >= reminder.everyDays;
}

/**
 * The reminder after being completed today. Recurring reminders come back
 * later; one-off reminders are finished, so the result is `null`.
 */
export function completeReminder(reminder: Reminder, today: IsoDate): Reminder | null {
  if (reminder.everyDays === undefined) return null;
  return { ...reminder, lastCompleted: today };
}
