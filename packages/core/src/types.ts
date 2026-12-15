/** A calendar day in the family's timezone, as YYYY-MM-DD. */
export type IsoDate = string;

export type Effort = "easy" | "medium" | "hard";

/** A person or pet that appears in the scene. Fully configurable per family. */
export interface Member {
  id: string;
  name: string;
  kind: "adult" | "child" | "pet";
  /** Key of the character art chosen for this member. */
  avatar?: string;
}

export interface Todo {
  id: string;
  text: string;
  done: boolean;
  day: IsoDate;
  memberId?: string;
}

/** A recurring chore or a one-off reminder. */
export interface Reminder {
  id: string;
  text: string;
  effort: Effort;
  memberId?: string;
  /** One-off reminders are due on this day and disappear once completed. */
  dueOn?: IsoDate;
  /** Recurring reminders come back this many days after being completed. */
  everyDays?: number;
  lastCompleted?: IsoDate;
}

/**
 * A routine is tracked on a punch card: each time it is done, one hole is
 * punched. A full card earns a star and a fresh card starts.
 */
export interface Routine {
  id: string;
  text: string;
  memberId?: string;
  /** How many holes a card has. */
  punchesToComplete: number;
  /** Holes punched on the current card. */
  punches: number;
  cardsCompleted: number;
  /** The day of each recent punch, oldest first. One entry per punch. */
  punchDates: IsoDate[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  /** ISO 8601 date-time, or an IsoDate for all-day events. */
  start: string;
  end?: string;
  allDay: boolean;
  calendar: string;
}

export interface Birthday {
  id: string;
  name: string;
  /** 1-12 */
  month: number;
  /** 1-31 */
  day: number;
  /** Birth year, if known. Lets the dashboard show the age being celebrated. */
  year?: number;
}

export interface Book {
  id: string;
  title: string;
  author?: string;
  chaptersTotal?: number;
  chapterCurrent: number;
  finishedOn?: IsoDate;
  /** 1-5, given by the reader when the book is finished. */
  rating?: number;
}

/** What the family did today that counts toward energy. */
export interface DayActivity {
  todosDone: number;
  chaptersRead: number;
  /** Punches made on routine cards. */
  routinePunches: number;
  remindersDone: Effort[];
}

/** Things done on a given day that are not stored on the items themselves. */
export interface DayLog {
  day: IsoDate;
  chaptersRead: number;
  remindersDone: Effort[];
}

/** Long-lived progress: it only ever grows. */
export interface Progress {
  stars: number;
  /** Days on which a star was earned. */
  starDays: IsoDate[];
  villageStage: number;
}
