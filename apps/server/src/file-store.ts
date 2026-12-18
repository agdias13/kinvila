import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  defaultSettings,
  emptyDayLog,
  emptyProgress,
  newRoutine,
  type Birthday,
  type Book,
  type DataStore,
  type DayLog,
  type IsoDate,
  type Member,
  type Progress,
  type Reminder,
  type Routine,
  type Settings,
  type Todo,
} from "@kinvila/core";

/** How many days of day logs to keep; older ones no longer affect anything. */
const DAY_LOG_DAYS = 60;

/**
 * One JSON file on disk. Writes go to a temporary file that is then renamed
 * over the real one, so a crash mid-write never leaves a half-written file,
 * and changes are queued so two requests cannot overwrite each other.
 */
class JsonFile<T> {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly path: string,
    private readonly fallback: () => T,
  ) {}

  async read(): Promise<T> {
    await this.queue.catch(() => undefined);
    return this.load();
  }

  update(change: (current: T) => T): Promise<void> {
    const run = this.queue
      .catch(() => undefined)
      .then(async () => {
        const next = change(await this.load());
        const tmp = `${this.path}.tmp`;
        await writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, "utf8");
        await rename(tmp, this.path);
      });
    this.queue = run;
    return run;
  }

  private async load(): Promise<T> {
    let text: string;
    try {
      text = await readFile(this.path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return this.fallback();
      throw error;
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error(`${this.path} is not valid JSON. Fix or remove the file and try again.`);
    }
  }
}

interface WithId {
  id: string;
}

function upsert<T extends WithId>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];
}

function without<T extends WithId>(list: T[], id: string): T[] {
  return list.filter((x) => x.id !== id);
}

/** A family's data as JSON files in one folder. */
export class FileStore implements DataStore {
  private readonly members: JsonFile<Member[]>;
  private readonly todos: JsonFile<Todo[]>;
  private readonly reminders: JsonFile<Reminder[]>;
  private readonly routines: JsonFile<Routine[]>;
  private readonly birthdays: JsonFile<Birthday[]>;
  private readonly books: JsonFile<Book[]>;
  private readonly dayLogs: JsonFile<Record<IsoDate, DayLog>>;
  private readonly progress: JsonFile<Progress>;
  private readonly settings: JsonFile<Settings>;

  private constructor(dir: string) {
    const list = <T>(name: string) => new JsonFile<T[]>(join(dir, name), () => []);
    this.members = list("members.json");
    this.todos = list("todos.json");
    this.reminders = list("reminders.json");
    this.routines = list("routines.json");
    this.birthdays = list("birthdays.json");
    this.books = list("books.json");
    this.dayLogs = new JsonFile(join(dir, "day-logs.json"), () => ({}));
    this.progress = new JsonFile(join(dir, "progress.json"), emptyProgress);
    this.settings = new JsonFile(join(dir, "settings.json"), defaultSettings);
  }

  /** Opens the store, creating the folder if it does not exist yet. */
  static async open(dir: string): Promise<FileStore> {
    await mkdir(dir, { recursive: true });
    return new FileStore(dir);
  }

  getMembers = () => this.members.read();
  saveMembers = (members: Member[]) => this.members.update(() => members);

  getTodos = async (day: IsoDate) => (await this.todos.read()).filter((t) => !t.done || t.day === day);
  saveTodo = (todo: Todo) => this.todos.update((all) => upsert(all, todo));
  deleteTodo = (id: string) => this.todos.update((all) => without(all, id));

  getReminders = () => this.reminders.read();
  saveReminder = (reminder: Reminder) => this.reminders.update((all) => upsert(all, reminder));
  deleteReminder = (id: string) => this.reminders.update((all) => without(all, id));

  // Fills in punch-card fields for routines saved before they existed.
  getRoutines = async () =>
    (await this.routines.read()).map((r) => ({ ...newRoutine({ id: r.id, text: r.text }), ...r }));
  saveRoutine = (routine: Routine) => this.routines.update((all) => upsert(all, routine));
  deleteRoutine = (id: string) => this.routines.update((all) => without(all, id));

  getBirthdays = () => this.birthdays.read();
  saveBirthday = (birthday: Birthday) => this.birthdays.update((all) => upsert(all, birthday));
  deleteBirthday = (id: string) => this.birthdays.update((all) => without(all, id));

  getBooks = () => this.books.read();
  saveBook = (book: Book) => this.books.update((all) => upsert(all, book));
  deleteBook = (id: string) => this.books.update((all) => without(all, id));

  getDayLog = async (day: IsoDate) => (await this.dayLogs.read())[day] ?? emptyDayLog(day);
  saveDayLog = (log: DayLog) =>
    this.dayLogs.update((all) => {
      const days = Object.keys({ ...all, [log.day]: log }).sort().slice(-DAY_LOG_DAYS);
      const kept: Record<IsoDate, DayLog> = {};
      for (const day of days) kept[day] = day === log.day ? log : all[day]!;
      return kept;
    });

  getSettings = async () => ({ ...defaultSettings(), ...(await this.settings.read()) });
  saveSettings = (settings: Settings) => this.settings.update(() => settings);

  // Fills in fields added after a family's progress was first saved.
  getProgress = async (): Promise<Progress> => {
    const saved = await this.progress.read();
    return {
      stars: saved.stars ?? 0,
      starDays: saved.starDays ?? [],
      tasksDone: saved.tasksDone ?? 0,
      ...(saved.members ? { members: saved.members } : {}),
    };
  };
  saveProgress = (progress: Progress) => this.progress.update(() => progress);
}
