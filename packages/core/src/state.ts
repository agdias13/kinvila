import type { BirthdayOccurrence } from "./birthdays.ts";
import type { Book, IsoDate, Member, Progress, Reminder, Routine, Todo } from "./types.ts";

/** One star earner's day. */
export interface PersonStatus {
  memberId: string;
  energy: number;
  stars: number;
}

export interface EnergyStatus {
  /** The family's shared bar, used while nobody earns stars of their own. */
  energy: number;
  energyMax: number;
  progress: Progress;
  /** Each star earner's bar and stars; empty before the family is set up. */
  people: PersonStatus[];
  /** The stars the farm has grown to. */
  farmStars: number;
  /** Set when whoever runs this Kinvila stops the farm from growing past this many stars. People keep earning theirs. */
  farmLimit?: number;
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
