import IcalExpander from "ical-expander";
import type { Birthday, CalendarBirthday, CalendarSource, DayEvent, EventsResponse, IsoDate } from "@kinvila/core";
import { birthdayName, isBirthdayCalendar, sameBirthday } from "./birthday-titles.ts";
import { addDays, calendarDayIn, startOfDayIn } from "./clock.ts";

type Fetch = typeof fetch;

/** How long a downloaded calendar is reused before asking again. */
const CACHE_MS = 5 * 60_000;

/** The largest calendar feed the server downloads; far more than years of a busy family's events. */
const FEED_MAX_BYTES = 20_000_000;

/** A response's text, refusing to read past `max` bytes. */
async function textUpTo(response: Response, max: number): Promise<string> {
  if (Number(response.headers.get("content-length")) > max) throw new Error("too large");
  if (!response.body) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > max) throw new Error("too large");
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

interface IcalTime {
  isDate: boolean;
  toJSDate(): Date;
  toString(): string;
}
interface Occurrence {
  id: string;
  title: string;
  start: IcalTime;
  end: IcalTime;
}

function occurrences(ics: string, from: Date, to: Date): Occurrence[] {
  const found = new IcalExpander({ ics, maxIterations: 2000 }).between(from, to);
  return [
    ...found.events.map((e) => ({
      id: String(e.uid),
      title: String(e.summary ?? ""),
      start: e.startDate as IcalTime,
      end: e.endDate as IcalTime,
    })),
    ...found.occurrences.map((o) => ({
      id: `${String(o.item.uid)}@${o.startDate.toString()}`,
      title: String(o.item.summary ?? ""),
      start: o.startDate as IcalTime,
      end: o.endDate as IcalTime,
    })),
  ];
}

/**
 * The events of one calendar feed that fall on `days` consecutive local days
 * starting at `firstDay`. An event spanning several days is listed on each.
 */
export function eventsFromIcs(
  ics: string,
  calendar: string,
  firstDay: IsoDate,
  days: number,
  timeZone: string | undefined,
): DayEvent[] {
  const windowStart = startOfDayIn(timeZone, firstDay);
  const windowEnd = startOfDayIn(timeZone, addDays(firstDay, days));
  // Asked a day wider on each side so all-day events, which have no timezone, are not missed.
  const all = occurrences(ics, new Date(windowStart.getTime() - 86_400_000), new Date(windowEnd.getTime() + 86_400_000));

  const out: DayEvent[] = [];
  for (const item of all) {
    const title = item.title.trim() || "(No title)";
    for (let i = 0; i < days; i++) {
      const day = addDays(firstDay, i);
      if (item.start.isDate) {
        const startDay = item.start.toString().slice(0, 10);
        const endDay = item.end.toString().slice(0, 10); // exclusive
        const covers = startDay === endDay ? day === startDay : day >= startDay && day < endDay;
        if (covers) out.push({ id: `${item.id}#${day}`, title, calendar, allDay: true, day });
      } else {
        const start = item.start.toJSDate();
        const end = item.end.toJSDate();
        const dayStart = startOfDayIn(timeZone, day);
        const dayEnd = startOfDayIn(timeZone, addDays(day, 1));
        const zeroLength = end.getTime() === start.getTime();
        const overlaps = zeroLength ? start >= dayStart && start < dayEnd : start < dayEnd && end > dayStart;
        if (overlaps) {
          out.push({
            id: `${item.id}#${day}`,
            title,
            calendar,
            allDay: false,
            day,
            start: start.toISOString(),
            end: end.toISOString(),
          });
        }
      }
    }
  }
  return out;
}

/** An event as the feed writes it, before its repeats are worked out. The library has these but does not type them. */
interface FeedEvent {
  summary: string | null;
  startDate: IcalTime;
  isRecurrenceException(): boolean;
  component: { getFirstPropertyValue(name: "rrule"): { freq?: string; until?: IcalTime | null } | null };
}

/** A yearly event that starts this long ago was given the birth year: nobody was keeping a calendar feed yet. */
const BIRTH_YEAR_LATEST = 2004;

/** How far from today a birthday written as a single event, not a yearly one, may be. */
const SINGLE_EVENT_DAYS = 400;

/**
 * The birthdays among a calendar's events: the ones that say so in their title
 * and, in a calendar kept for birthdays, every all-day event.
 */
export function birthdaysFromIcs(ics: string, calendar: string, today: IsoDate, timeZone: string | undefined): Omit<CalendarBirthday, "known">[] {
  const all = isBirthdayCalendar(calendar);
  const out: Omit<CalendarBirthday, "known">[] = [];
  const { events } = new IcalExpander({ ics, skipInvalidDates: true }) as unknown as { events: FeedEvent[] };
  for (const event of events) {
    // One changed date of a repeating event says nothing about the day itself.
    if (event.isRecurrenceException()) continue;
    const start = event.startDate;
    const name = birthdayName(String(event.summary ?? ""), all && start.isDate);
    if (!name) continue;
    const rule = event.component.getFirstPropertyValue("rrule");
    const yearly = rule?.freq === "YEARLY";
    if (rule && !yearly) continue;
    // Something that happens once at a set time is a party, not the birthday.
    if (!yearly && !start.isDate) continue;
    const date = start.isDate ? start.toString().slice(0, 10) : calendarDayIn(timeZone, start.toJSDate());
    if (yearly) {
      if (rule.until && rule.until.toString().slice(0, 10) < today) continue;
    } else if (date < addDays(today, -SINGLE_EVENT_DAYS) || date > addDays(today, SINGLE_EVENT_DAYS)) continue;
    const [year, month, day] = date.split("-").map(Number) as [number, number, number];
    const born = yearly && year >= 1900 && year <= BIRTH_YEAR_LATEST;
    out.push({ name: name.slice(0, 200), month, day, ...(born ? { year } : {}) });
  }
  return out;
}

function byDayThenTime(a: DayEvent, b: DayEvent): number {
  return (
    a.day.localeCompare(b.day) ||
    Number(b.allDay) - Number(a.allDay) ||
    (a.start ?? "").localeCompare(b.start ?? "") ||
    a.title.localeCompare(b.title)
  );
}

/** A feed address as something `fetch` accepts; `webcal:` is how calendar apps spell `https:`. */
export function feedUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim().replace(/^webcal:/i, "https:"));
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** Downloads calendar feeds, remembering each for a few minutes. */
export class CalendarReader {
  private readonly cache = new Map<string, { at: number; ics: string }>();

  constructor(
    private readonly fetcher: Fetch,
    private readonly now: () => Date,
  ) {}

  private async download(source: CalendarSource): Promise<string> {
    const cached = this.cache.get(source.url);
    const nowMs = this.now().getTime();
    if (cached && nowMs - cached.at < CACHE_MS) return cached.ics;
    try {
      const url = feedUrl(source.url);
      if (!url) throw new Error("not a web address");
      const response = await this.fetcher(url, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const ics = await textUpTo(response, FEED_MAX_BYTES);
      if (!ics.includes("BEGIN:VCALENDAR")) throw new Error("not a calendar");
      this.cache.set(source.url, { at: nowMs, ics });
      return ics;
    } catch (error) {
      // A calendar that was readable before keeps showing its last known events.
      if (cached) return cached.ics;
      throw error;
    }
  }

  async events(sources: CalendarSource[], timeZone: string | undefined, days: number): Promise<EventsResponse> {
    const today = calendarDayIn(timeZone, this.now());
    const failed: string[] = [];
    const lists = await Promise.all(
      sources.map(async (source) => {
        try {
          return eventsFromIcs(await this.download(source), source.name, today, days, timeZone);
        } catch {
          failed.push(source.name);
          return [];
        }
      }),
    );
    return { today, events: lists.flat().sort(byDayThenTime), failed };
  }

  /** The birthdays in the family's calendars, each once, told apart from the ones already on their list. */
  async birthdays(sources: CalendarSource[], timeZone: string | undefined, saved: Birthday[]): Promise<{ birthdays: CalendarBirthday[]; failed: string[] }> {
    const today = calendarDayIn(timeZone, this.now());
    const failed: string[] = [];
    const lists = await Promise.all(
      sources.map(async (source) => {
        try {
          return birthdaysFromIcs(await this.download(source), source.name, today, timeZone);
        } catch {
          failed.push(source.name);
          return [];
        }
      }),
    );
    const birthdays: CalendarBirthday[] = [];
    for (const found of lists.flat()) {
      const twin = birthdays.find((b) => sameBirthday(b, found));
      if (!twin) birthdays.push({ ...found, known: saved.some((b) => sameBirthday(b, found)) });
      else if (twin.year === undefined && found.year !== undefined) twin.year = found.year;
    }
    birthdays.sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name));
    return { birthdays, failed };
  }
}
