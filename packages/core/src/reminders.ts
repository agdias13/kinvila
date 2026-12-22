import { addDays, daysBetween, weekdayOf } from "./dates.ts";
import type { IsoDate, Reminder } from "./types.ts";

/** Whether a reminder comes back after being completed. */
export function recurs(reminder: Reminder): boolean {
  return reminder.everyDays !== undefined || reminder.weekdays !== undefined;
}

/**
 * Whether one of the reminder's days of the week has come since it was last
 * done (or since it was added): today, or an earlier one that was missed.
 */
function weekdayCame(reminder: Reminder, weekdays: number[], today: IsoDate): boolean {
  for (let back = 0; back < 7; back++) {
    const day = addDays(today, -back);
    if (reminder.lastCompleted !== undefined && day <= reminder.lastCompleted) return false;
    if (reminder.startsOn !== undefined && day < reminder.startsOn) return false;
    if (weekdays.includes(weekdayOf(day))) return true;
  }
  return false;
}

/** Whether a reminder should show up today. */
export function isDue(reminder: Reminder, today: IsoDate): boolean {
  if (reminder.dueOn !== undefined) return reminder.dueOn <= today;
  if (reminder.weekdays !== undefined) return weekdayCame(reminder, reminder.weekdays, today);
  if (reminder.everyDays === undefined || reminder.lastCompleted === undefined) return true;
  // The days are counted from the day it was last done, not from the day it was due.
  return daysBetween(reminder.lastCompleted, today) >= reminder.everyDays;
}

/**
 * The reminder after being completed today. Recurring reminders come back
 * later; one-off reminders are finished, so the result is `null`.
 */
export function completeReminder(reminder: Reminder, today: IsoDate): Reminder | null {
  if (!recurs(reminder)) return null;
  return { ...reminder, lastCompleted: today };
}

/**
 * The next day a reminder shows up: today when it is due now (or overdue),
 * otherwise the first day ahead on which it will be.
 */
export function nextDue(reminder: Reminder, today: IsoDate): IsoDate {
  if (isDue(reminder, today)) return today;
  if (reminder.dueOn !== undefined) return reminder.dueOn;
  if (reminder.weekdays !== undefined && reminder.weekdays.length > 0) {
    for (let ahead = 1; ahead <= 7; ahead++) {
      const day = addDays(today, ahead);
      if (reminder.startsOn !== undefined && day < reminder.startsOn) continue;
      if (reminder.weekdays.includes(weekdayOf(day))) return day;
    }
    return addDays(today, 1);
  }
  if (reminder.everyDays !== undefined && reminder.lastCompleted !== undefined) return addDays(reminder.lastCompleted, reminder.everyDays);
  return today;
}
