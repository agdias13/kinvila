import { describe, expect, it } from "vitest";
import { CalendarReader, eventsFromIcs, feedUrl } from "./calendar.ts";
import { calendarDayIn, startOfDayIn } from "./clock.ts";
import { ICS } from "./test-fixtures.ts";

const LA = "America/Los_Angeles";

describe("clock helpers", () => {
  it("finds local days and when they start, across daylight saving", () => {
    expect(calendarDayIn(LA, new Date("2026-12-16T03:00:00Z"))).toBe("2026-12-15");
    expect(startOfDayIn(LA, "2026-12-15").toISOString()).toBe("2026-12-15T08:00:00.000Z");
    expect(startOfDayIn(LA, "2026-07-01").toISOString()).toBe("2026-07-01T07:00:00.000Z");
    expect(startOfDayIn(LA, "2026-03-08").toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(startOfDayIn(LA, "2026-03-09").toISOString()).toBe("2026-03-09T07:00:00.000Z");
    expect(startOfDayIn("UTC", "2026-12-15").toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });
});

describe("eventsFromIcs", () => {
  const list = eventsFromIcs(ICS, "Family", "2026-12-15", 10, LA);
  const brief = list
    .map((e) => `${e.day} ${e.title}${e.allDay ? " (all day)" : ` ${e.start}`}`)
    .sort();

  it("expands repeating events, honors skipped dates and places events on local days", () => {
    expect(brief).toEqual([
      "2026-12-15 Dinner with friends 2026-12-16T03:00:00.000Z",
      "2026-12-15 Swim class 2026-12-16T00:30:00.000Z",
      "2026-12-17 Family trip (all day)",
      "2026-12-18 Family trip (all day)",
    ]);
    expect(list.every((e) => e.calendar === "Family")).toBe(true);
  });

  it("returns nothing outside the asked days", () => {
    expect(eventsFromIcs(ICS, "Family", "2026-12-16", 1, LA)).toEqual([]);
    expect(eventsFromIcs(ICS, "Family", "2026-12-29", 1, LA).map((e) => e.title)).toEqual(["Swim class"]);
  });
});

describe("CalendarReader", () => {
  it("accepts web and webcal addresses only", () => {
    expect(feedUrl("webcal://example.com/a.ics")?.href).toBe("https://example.com/a.ics");
    expect(feedUrl(" https://example.com/a.ics ")?.host).toBe("example.com");
    expect(feedUrl("file:///etc/passwd")).toBeNull();
    expect(feedUrl("not a url")).toBeNull();
  });

  it("merges calendars in order, reports the ones that fail and reuses downloads", async () => {
    let clock = new Date("2026-12-15T18:00:00Z");
    let calls = 0;
    let broken = false;
    const fetcher = (async (input: URL | string) => {
      calls++;
      const url = String(input);
      if (url.includes("down") || broken) return new Response("nope", { status: 500 });
      return new Response(ICS);
    }) as typeof fetch;
    const reader = new CalendarReader(fetcher, () => clock);
    const sources = [
      { id: "1", name: "Family", url: "https://example.com/family.ics" },
      { id: "2", name: "Work", url: "https://example.com/down.ics" },
    ];

    const first = await reader.events(sources, LA, 10);
    expect(first.today).toBe("2026-12-15");
    expect(first.failed).toEqual(["Work"]);
    expect(first.events.map((e) => e.title)).toEqual(["Swim class", "Dinner with friends", "Family trip", "Family trip"]);
    expect(calls).toBe(2);

    await reader.events([sources[0]!], LA, 10);
    expect(calls).toBe(2);

    clock = new Date("2026-12-15T18:06:00Z");
    broken = true;
    const stale = await reader.events([sources[0]!], LA, 10);
    expect(calls).toBe(3);
    expect(stale.failed).toEqual([]);
    expect(stale.events).toHaveLength(4);
  });

  it("gives up on a feed larger than the limit without reading the rest", async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent++;
        controller.enqueue(new TextEncoder().encode("BEGIN:VCALENDAR\n".padEnd(1_000_000, "x")));
      },
    });
    const reader = new CalendarReader((async () => new Response(endless)) as typeof fetch, () => new Date("2026-12-15T18:00:00Z"));
    const result = await reader.events([{ id: "1", name: "Huge", url: "https://example.com/huge.ics" }], LA, 10);
    expect(result.failed).toEqual(["Huge"]);
    expect(sent).toBeLessThan(25);
  });
});
