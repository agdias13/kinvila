import type { TemperatureUnit } from "./weather.ts";

export interface Location {
  name: string;
  latitude: number;
  longitude: number;
}

/** A calendar the dashboard reads events from, as an iCalendar (ICS) feed. */
export interface CalendarSource {
  id: string;
  name: string;
  /** The feed address. It usually contains a secret token, so it never leaves the server. */
  url: string;
}

export interface Settings {
  location?: Location;
  temperatureUnit: TemperatureUnit;
  calendars: CalendarSource[];
}

export function defaultSettings(): Settings {
  return { temperatureUnit: "celsius", calendars: [] };
}

/** Settings as the dashboard sees them: calendar addresses are reduced to their host. */
export interface PublicSettings extends Omit<Settings, "calendars"> {
  calendars: { id: string; name: string; host: string }[];
}

export interface DayEvent {
  id: string;
  title: string;
  calendar: string;
  allDay: boolean;
  /** The local day this entry is listed under. */
  day: string;
  /** ISO 8601 instant for timed events; omitted for all-day events. */
  start?: string;
  end?: string;
}

/** A birthday found among a calendar's events, ready to be added to the family's list. */
export interface CalendarBirthday {
  name: string;
  month: number;
  day: number;
  /** Only when the calendar plainly gives the birth year. */
  year?: number;
  /** Whether the family's list already has it. */
  known: boolean;
}

export interface CalendarBirthdaysResponse {
  /** How many calendars are connected. */
  calendars: number;
  /** In the order of the year, January first. */
  birthdays: CalendarBirthday[];
  /** Calendars that could not be loaded, by name. */
  failed: string[];
}

export interface EventsResponse {
  /** The local calendar day the list starts on. */
  today: string;
  events: DayEvent[];
  /** Calendars that could not be loaded, by name. */
  failed: string[];
}
