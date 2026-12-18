import type { Settings } from "./settings.ts";
import type {
  Birthday,
  Book,
  DayLog,
  IsoDate,
  Member,
  Progress,
  Reminder,
  Routine,
  Todo,
} from "./types.ts";

/**
 * Where a family's data lives. The self-hosted server ships a local
 * implementation; other backends implement this same interface, so nothing
 * above it needs to know where the data is.
 */
export interface DataStore {
  getMembers(): Promise<Member[]>;
  saveMembers(members: Member[]): Promise<void>;

  /** Everything still to do, whichever day it was added, and what was finished on `day`. A todo stays until it is done or deleted. */
  getTodos(day: IsoDate): Promise<Todo[]>;
  saveTodo(todo: Todo): Promise<void>;
  deleteTodo(id: string): Promise<void>;

  getReminders(): Promise<Reminder[]>;
  saveReminder(reminder: Reminder): Promise<void>;
  deleteReminder(id: string): Promise<void>;

  getRoutines(): Promise<Routine[]>;
  saveRoutine(routine: Routine): Promise<void>;
  deleteRoutine(id: string): Promise<void>;

  getBirthdays(): Promise<Birthday[]>;
  saveBirthday(birthday: Birthday): Promise<void>;
  deleteBirthday(id: string): Promise<void>;

  getBooks(): Promise<Book[]>;
  saveBook(book: Book): Promise<void>;
  deleteBook(id: string): Promise<void>;

  getDayLog(day: IsoDate): Promise<DayLog>;
  saveDayLog(log: DayLog): Promise<void>;

  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;

  getProgress(): Promise<Progress>;
  saveProgress(progress: Progress): Promise<void>;
}
