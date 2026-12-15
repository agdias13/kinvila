import type { BirthdayOccurrence } from "./birthdays.ts";
import type { Book, IsoDate, Member, Progress, Reminder, Routine, Todo } from "./types.ts";

export interface EnergyStatus {
  energy: number;
  energyMax: number;
  progress: Progress;
}

/** Everything the dashboard shows for one day, as returned by `GET /api/state`. */
export interface DayState extends EnergyStatus {
  day: IsoDate;
  members: Member[];
  todos: Todo[];
  /** Only the reminders that are due today. */
  reminders: Reminder[];
  routines: (Routine & { punchedToday: boolean; streak: number })[];
  /** Birthdays coming up soon, soonest first. */
  birthdays: BirthdayOccurrence[];
  books: Book[];
}
