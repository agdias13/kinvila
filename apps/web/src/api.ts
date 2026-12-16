import type {
  DayState,
  Effort,
  EventsResponse,
  Location,
  Member,
  PublicSettings,
  TemperatureUnit,
  Weather,
} from "@kinvila/core";
import { strings } from "./i18n/index.ts";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      ...(body === undefined
        ? {}
        : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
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
  return data as T;
}

export interface NewReminder {
  text: string;
  effort: Effort;
  memberId?: string;
  dueOn?: string;
  everyDays?: number;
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
  deleteTodo: (id: string) => request("DELETE", `/api/todos/${id}`),

  addReminder: (reminder: NewReminder) => request("POST", "/api/reminders", reminder),
  completeReminder: (id: string) => request("POST", `/api/reminders/${id}/complete`),
  deleteReminder: (id: string) => request("DELETE", `/api/reminders/${id}`),

  addRoutine: (text: string, punchesToComplete: number, memberId?: string) =>
    request("POST", "/api/routines", { text, punchesToComplete, memberId }),
  punchRoutine: (id: string) => request("POST", `/api/routines/${id}/punch`),
  unpunchRoutine: (id: string) => request("POST", `/api/routines/${id}/unpunch`),
  deleteRoutine: (id: string) => request("DELETE", `/api/routines/${id}`),

  addBirthday: (birthday: { name: string; month: number; day: number; year?: number }) =>
    request("POST", "/api/birthdays", birthday),
  listBirthdays: () =>
    request<{ id: string; name: string; month: number; day: number; year?: number }[]>("GET", "/api/birthdays"),
  deleteBirthday: (id: string) => request("DELETE", `/api/birthdays/${id}`),

  addBook: (book: { title: string; author?: string; chaptersTotal?: number; memberId?: string }) =>
    request("POST", "/api/books", book),
  readChapter: (id: string) => request("POST", `/api/books/${id}/chapter`),
  finishBook: (id: string, rating: number) => request("POST", `/api/books/${id}/finish`, { rating }),
  deleteBook: (id: string) => request("DELETE", `/api/books/${id}`),
};
