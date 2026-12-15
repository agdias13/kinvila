import { daysBetween } from "./dates.ts";
import type { Birthday, IsoDate } from "./types.ts";

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function parse(day: IsoDate): { y: number; m: number; d: number } {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) throw new Error(`Invalid date: ${day}`);
  return { y, m, d };
}

/** The date a birthday is celebrated in a given year (Feb 29 falls on Feb 28 in non-leap years). */
export function occurrenceIn(birthday: Birthday, year: number): IsoDate {
  const day = birthday.month === 2 && birthday.day === 29 && !isLeap(year) ? 28 : birthday.day;
  const mm = String(birthday.month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

export interface BirthdayOccurrence {
  birthday: Birthday;
  date: IsoDate;
  daysAway: number;
  /** Age being celebrated, when the birth year is known. */
  turning?: number;
}

/** Birthdays from `today` through the next `withinDays` days, soonest first. */
export function upcomingBirthdays(
  birthdays: Birthday[],
  today: IsoDate,
  withinDays = 0,
): BirthdayOccurrence[] {
  const { y } = parse(today);
  const out: BirthdayOccurrence[] = [];
  for (const birthday of birthdays) {
    let year = y;
    let date = occurrenceIn(birthday, year);
    if (date < today) {
      year += 1;
      date = occurrenceIn(birthday, year);
    }
    const daysAway = daysBetween(today, date);
    if (daysAway > withinDays) continue;
    out.push({
      birthday,
      date,
      daysAway,
      ...(birthday.year ? { turning: year - birthday.year } : {}),
    });
  }
  return out.sort((a, b) => a.daysAway - b.daysAway || a.birthday.name.localeCompare(b.birthday.name));
}

export function birthdaysToday(birthdays: Birthday[], today: IsoDate): BirthdayOccurrence[] {
  return upcomingBirthdays(birthdays, today, 0);
}

/** Whether a month/day pair can exist (Feb 29 counts). */
export function isValidMonthDay(month: number, day: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const longest = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= longest[month - 1]!;
}
