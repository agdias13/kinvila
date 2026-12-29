import type {
  CalendarBirthdaysResponse,
  DayState,
  Effort,
  EventsResponse,
  Location,
  Member,
  PublicSettings,
  Reminder,
  TemperatureUnit,
  Weather,
} from "@kinvila/core";
import { strings } from "./i18n/index.ts";

/**
 * How often the dashboard asks the server for news, in milliseconds. The day
 * is reloaded every `day` while things are changing, and less and less often,
 * down to every `quietDay`, while nothing does. Nothing is asked at all while
 * the page is hidden.
 */
export interface Pace {
  day: number;
  quietDay: number;
  events: number;
  weather: number;
  settings: number;
}

/**
 * A way to be told the moment something changes on the server, instead of
 * finding out at the next look. It is given a function to call on every
 * change, with "settings" when it was the settings that changed, and returns
 * how to stop.
 */
export type Watch = (onChange: (what?: "settings") => void) => () => void;

/** Where the API lives, what every request must carry, and how often to ask. The defaults suit a server that also serves this page. */
let connection: { base: string; headers: () => Promise<Record<string, string>>; pace: Pace; watch: Watch | null } = {
  base: "",
  headers: async () => ({}),
  watch: null,
  // A server in the same house answers for free, so the day is simply reloaded every minute.
  pace: { day: 60_000, quietDay: 60_000, events: 5 * 60_000, weather: 15 * 60_000, settings: 30 * 60_000 },
};

/** How often to ask the server for news. */
export function pace(): Pace {
  return connection.pace;
}

/**
 * Calls `onChange` whenever the server says something changed, if it can say
 * so, a moment after the change, so that a burst of changes is one call.
 * Returns how to stop.
 */
export function watchChanges(onChange: (what?: "settings") => void): () => void {
  if (!connection.watch) return () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settings = false;
  const stop = connection.watch((what) => {
    settings ||= what === "settings";
    clearTimeout(timer);
    timer = setTimeout(() => {
      const which = settings ? "settings" : undefined;
      settings = false;
      onChange(which);
    }, 300);
  });
  return () => {
    clearTimeout(timer);
    stop();
  };
}

/**
 * Points the dashboard at an API somewhere else, such as a hosted one behind
 * a login: `base` goes before every path, and `headers` is asked for the
 * login details before each request. Where every request costs something,
 * `pace` can slow the asking down, and `watch` can make up for it by saying
 * when something changes.
 */
export function configureApi(next: { base?: string; headers?: () => Promise<Record<string, string>>; pace?: Partial<Pace>; watch?: Watch }): void {
  connection = {
    base: next.base ?? connection.base,
    headers: next.headers ?? connection.headers,
    pace: { ...connection.pace, ...next.pace },
    watch: next.watch ?? connection.watch,
  };
}

/** Who hears the day's state that comes back with a change (see `request`). */
let hearState: ((state: DayState) => void) | null = null;
export function onDayState(listener: ((state: DayState) => void) | null): void {
  hearState = listener;
}

/**
 * A change asks for the day's state back with it (`?with=state`), so the dashboard shows it without a second
 * request. A server that does not know how answers as before, and the dashboard asks again.
 */
export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  const change = method !== "GET";
  try {
    response = await fetch(connection.base + (change ? `${path}${path.includes("?") ? "&" : "?"}with=state` : path), {
      method,
      headers: { ...(await connection.headers()), ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error(strings().errors.unreachable);
  }
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => null)) as { error?: string; code?: string; params?: Record<string, string> } | null;
  if (!response.ok) {
    // The server names what went wrong with a code; the text comes from the language files.
    const known = data?.code ? strings().errors.codes[data.code] : undefined;
    throw new Error(known ? known(data?.params ?? {}) : (data?.error ?? strings().errors.server(response.status)));
  }
  const both = data as { result?: unknown; dayState?: DayState } | null;
  if (change && both && typeof both === "object" && "dayState" in both && "result" in both) {
    hearState?.(both.dayState!);
    return both.result as T;
  }
  return data as T;
}

export interface NewReminder {
  text: string;
  effort: Effort;
  memberId?: string;
  dueOn?: string;
  everyDays?: number;
  /** 0 for Sunday to 6 for Saturday. */
  weekdays?: number[];
}

/** How a reminder comes back, when it is changed: once, on a date, every few days, or on days of the week. */
export type ReminderWhen = { once: true } | { dueOn: string } | { everyDays: number } | { weekdays: number[] };
export interface ReminderEdit {
  text?: string;
  effort?: Effort;
  when?: ReminderWhen;
}

export interface SettingsInput {
  location: Location | null;
  temperatureUnit: TemperatureUnit;
  /** `url` is left out to keep the address already saved for that calendar. */
  calendars: { id?: string; name: string; url?: string }[];
}

export const api = {
  state: () => request<DayState>("GET", "/api/state"),
  settings: () => request<PublicSettings>("GET", "/api/settings"),
  saveSettings: (settings: SettingsInput) => request<PublicSettings>("PUT", "/api/settings", settings),
  events: (days: number) => request<EventsResponse>("GET", `/api/events?days=${days}`),
  weather: () => request<{ weather: Weather | null }>("GET", "/api/weather"),
  places: (query: string) => request<Location[]>("GET", `/api/places?q=${encodeURIComponent(query)}`),
  saveMembers: (members: Member[]) => request("PUT", "/api/members", members),

  addTodo: (text: string, memberId?: string) => request("POST", "/api/todos", { text, memberId }),
  setTodoDone: (id: string, done: boolean) => request("PATCH", `/api/todos/${id}`, { done }),
  /** `memberId` undefined makes it everyone's. */
  setTodoOwner: (id: string, memberId: string | undefined) => request("PATCH", `/api/todos/${id}`, { memberId: memberId ?? null }),
  editTodo: (id: string, text: string) => request("PATCH", `/api/todos/${id}`, { text }),
  deleteTodo: (id: string) => request("DELETE", `/api/todos/${id}`),

  addReminder: (reminder: NewReminder) => request("POST", "/api/reminders", reminder),
  completeReminder: (id: string) => request("POST", `/api/reminders/${id}/complete`),
  deleteReminder: (id: string) => request("DELETE", `/api/reminders/${id}`),
  editReminder: (id: string, edit: ReminderEdit) => request("PATCH", `/api/reminders/${id}`, edit),
  /** Every reminder, not only today's: the ones still ahead too. */
  allReminders: () => request<Reminder[]>("GET", "/api/reminders"),
  setReminderOwner: (id: string, memberId: string | undefined) => request("PATCH", `/api/reminders/${id}`, { memberId: memberId ?? null }),

  addRoutine: (text: string, punchesToComplete: number, memberId?: string) =>
    request("POST", "/api/routines", { text, punchesToComplete, memberId }),
  punchRoutine: (id: string) => request("POST", `/api/routines/${id}/punch`),
  unpunchRoutine: (id: string) => request("POST", `/api/routines/${id}/unpunch`),
  deleteRoutine: (id: string) => request("DELETE", `/api/routines/${id}`),
  editRoutine: (id: string, edit: { text?: string; punchesToComplete?: number }) => request("PATCH", `/api/routines/${id}`, edit),

  addBirthday: (birthday: { name: string; month: number; day: number; year?: number }) =>
    request("POST", "/api/birthdays", birthday),
  /** The birthdays in the given calendars, by id. */
  calendarBirthdays: (calendars: string[]) =>
    request<CalendarBirthdaysResponse>("GET", `/api/birthdays/from-calendars?${new URLSearchParams(calendars.map((id) => ["calendar", id]))}`),
  importBirthdays: (birthdays: { name: string; month: number; day: number }[]) =>
    request<{ added: number }>("POST", "/api/birthdays/import", { birthdays }),
  listBirthdays: () =>
    request<{ id: string; name: string; month: number; day: number; year?: number; ideas?: string[] }[]>("GET", "/api/birthdays"),
  setGiftIdeas: (id: string, ideas: string[]) => request("PATCH", `/api/birthdays/${id}`, { ideas }),
  deleteBirthday: (id: string) => request("DELETE", `/api/birthdays/${id}`),
  /** `year` null forgets the year. */
  editBirthday: (id: string, edit: { name: string; month: number; day: number; year: number | null }) => request("PATCH", `/api/birthdays/${id}`, edit),

  addBook: (book: { title: string; author?: string; chaptersTotal?: number; memberId?: string }) =>
    request("POST", "/api/books", book),
  readChapter: (id: string) => request("POST", `/api/books/${id}/chapter`),
  finishBook: (id: string, rating: number) => request("POST", `/api/books/${id}/finish`, { rating }),
  /** What a family that finished the farm does next. `goal` is the stars it took, as the scene says. */
  finishFarm: (choice: "keep" | "restart", goal: number) => request("POST", "/api/farm/finish", { choice, goal }),
  deleteBook: (id: string) => request("DELETE", `/api/books/${id}`),
  /** `null` forgets the author or the number of chapters. */
  editBook: (id: string, edit: { title: string; author: string | null; chaptersTotal: number | null }) => request("PATCH", `/api/books/${id}`, edit),
};
