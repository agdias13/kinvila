import { dashboardDay, type IsoDate } from "@kinvila/core";

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function localParts(timeZone: string | undefined, at: Date): LocalParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

const iso = (p: { year: number; month: number; day: number }): IsoDate =>
  new Date(Date.UTC(p.year, p.month - 1, p.day)).toISOString().slice(0, 10);

/** The dashboard day for a moment in time, in the family's timezone (it turns over at 6am). */
export function dayIn(timeZone: string | undefined, now: Date): IsoDate {
  return dashboardDay(localParts(timeZone, now));
}

/** The ordinary calendar day for a moment in time, in the family's timezone. */
export function calendarDayIn(timeZone: string | undefined, at: Date): IsoDate {
  return iso(localParts(timeZone, at));
}

/** The instant a calendar day starts in the family's timezone. */
export function startOfDayIn(timeZone: string | undefined, day: IsoDate): Date {
  const wanted = Date.parse(`${day}T00:00:00Z`);
  let guess = wanted;
  // The offset can differ around a daylight-saving change, so settle in two passes.
  for (let i = 0; i < 2; i++) {
    const p = localParts(timeZone, new Date(guess));
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    guess += wanted - shown;
  }
  return new Date(guess);
}

export function addDays(day: IsoDate, count: number): IsoDate {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
