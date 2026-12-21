/** A calendar day in the family's timezone, as YYYY-MM-DD. */
export type IsoDate = string;

export type Effort = "easy" | "medium" | "hard";

/** A person or pet that appears in the scene. Fully configurable per family. */
export interface Member {
  id: string;
  name: string;
  kind: "adult" | "child" | "pet";
  /** Which drawing the member uses, by its id in the scene's art. */
  character?: string;
  /** Skin and hair colors chosen for a person, as #rrggbb. Pets are drawn as they come. */
  look?: { skin: string; hair: string };
  /**
   * Whether this person has an energy bar and stars of their own, which the
   * farm waits for. Left off for pets and for people who do not take part,
   * such as a baby.
   */
  earnsStars?: boolean;
}

export interface Todo {
  id: string;
  text: string;
  done: boolean;
  /** The day it was added and, once done, the day it was finished: that is the day its energy counts for. */
  day: IsoDate;
  /** When it was added, so the newest show first. Todos added before this existed have none. */
  addedAt?: string;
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
  /**
   * Or they come back on fixed days of the week: 0 is Sunday, 6 is Saturday.
   * One that was not done on its day stays until it is.
   */
  weekdays?: number[];
  /** For `weekdays`: the first day it can be due, which is the day it was added. */
  startsOn?: IsoDate;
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
  /** The days recent cards were completed, oldest first. A full card fills that day's energy bar. */
  completedDates?: IsoDate[];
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
  /** Gift ideas for this person, jotted down whenever they come up. */
  ideas?: string[];
}

export interface Book {
  id: string;
  title: string;
  author?: string;
  chaptersTotal?: number;
  chapterCurrent: number;
  /** Whose book this is. Chapters of a shared book count for everyone. */
  memberId?: string;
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
  /** Routine cards completed that day. Any one fills the energy bar. */
  cardsCompleted?: number;
  remindersDone: Effort[];
}

/** Things done on a given day that are not stored on the items themselves. */
export interface DayLog {
  day: IsoDate;
  chaptersRead: number;
  remindersDone: Effort[];
  /** Whose each chapter and reminder was, in the same order as above; `null` is one shared by everyone. */
  chapterOwners?: (string | null)[];
  reminderOwners?: (string | null)[];
}

/** One person's stars. */
export interface MemberProgress {
  stars: number;
  /** Days on which this person filled their energy bar. */
  starDays: IsoDate[];
  /** The last day this person earned a star of any kind: for a full bar, or for a full routine card. */
  starOn?: IsoDate;
}

/** Long-lived progress: stars only ever grow, until the family finishes the scene and chooses to start it over. */
export interface Progress {
  /** The family's stars while nobody has stars of their own (before the family is set up). */
  stars: number;
  /** Days on which the day's star was earned. */
  starDays: IsoDate[];
  /** Todos and reminders finished since the family started; brings frogs to the pond. */
  tasksDone: number;
  /** Stars of each person who earns their own, by member id. */
  members?: Record<string, MemberProgress>;
  /** Set when the family finished the scene and chose to stay on it, so they are not asked again. */
  farmKept?: boolean;
  /** How many times the family finished the scene and started it over. */
  farmLaps?: number;
}
