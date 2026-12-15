import { dashboardDay, type IsoDate } from "@kinvila/core";

/** The dashboard day for a moment in time, in the family's timezone. */
export function dayIn(timeZone: string | undefined, now: Date): IsoDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return dashboardDay({ year: get("year"), month: get("month"), day: get("day"), hour: get("hour") });
}
