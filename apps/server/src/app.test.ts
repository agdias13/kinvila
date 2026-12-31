import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { dayIn } from "./clock.ts";
import { FileStore } from "./file-store.ts";
import { BIRTHDAYS_ICS, FORECAST, ICS } from "./test-fixtures.ts";

let dir: string;
let clock: Date;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "kinvila-api-"));
  clock = new Date("2026-12-15T18:00:00Z"); // 10:00 in Los Angeles
  app = createApp({
    store: await FileStore.open(dir),
    timeZone: "America/Los_Angeles",
    now: () => clock,
    fetch: (async (input: URL | string) => {
      const url = String(input);
      if (url.includes("open-meteo")) return Response.json(FORECAST);
      if (url.includes("family.ics")) return new Response(ICS);
      if (url.includes("birthdays.ics")) return new Response(BIRTHDAYS_ICS);
      return new Response("not found", { status: 404 });
    }) as typeof fetch,
  });
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const send = (method: string, path: string, json?: unknown) =>
  app.request(path, {
    method,
    ...(json === undefined
      ? {}
      : { body: JSON.stringify(json), headers: { "content-type": "application/json" } }),
  });
const post = async (path: string, json?: unknown) => (await send("POST", path, json)).json() as Promise<any>;
const state = async () => (await app.request("/api/state")).json() as Promise<any>;

describe("clock", () => {
  it("uses the family's timezone and the 6am reset", () => {
    expect(dayIn("America/Los_Angeles", new Date("2026-12-15T18:00:00Z"))).toBe("2026-12-15");
    expect(dayIn("America/Los_Angeles", new Date("2026-12-16T07:00:00Z"))).toBe("2026-12-15"); // 23:00
    expect(dayIn("America/Los_Angeles", new Date("2026-12-16T13:00:00Z"))).toBe("2026-12-15"); // 05:00
    expect(dayIn("America/Los_Angeles", new Date("2026-12-16T14:00:00Z"))).toBe("2026-12-16"); // 06:00
  });
});

describe("API", () => {
  it("answers the health check and starts with an empty day", async () => {
    expect((await app.request("/api/health")).status).toBe(200);
    expect(await state()).toMatchObject({
      day: "2026-12-15",
      members: [],
      todos: [],
      reminders: [],
      routines: [],
      birthdays: [],
      books: [],
      energy: 0,
      energyMax: 100,
      progress: { stars: 0, starDays: [] },
    });
  });

  it("changes whose a todo or a reminder is, to a person or to everyone, never to a pet", async () => {
    const family = [
      { id: "ana", name: "Ana", kind: "adult" },
      { id: "leo", name: "Leo", kind: "child" },
      { id: "rex", name: "Rex", kind: "pet", character: "dog" },
    ];
    expect((await send("PUT", "/api/members", family)).status).toBe(200);
    const todo = await post("/api/todos", { text: "Feed the fish", memberId: "ana" });
    expect(((await (await send("PATCH", `/api/todos/${todo.id}`, { memberId: "leo" })).json()) as any).todo).toMatchObject({ memberId: "leo", done: false });
    const shared = ((await (await send("PATCH", `/api/todos/${todo.id}`, { memberId: null })).json()) as any).todo;
    expect(shared).not.toHaveProperty("memberId");
    expect((await send("PATCH", `/api/todos/${todo.id}`, { memberId: "rex" })).status).toBe(404);
    expect((await send("PATCH", `/api/todos/${todo.id}`, { memberId: "nobody" })).status).toBe(404);

    const reminder = await post("/api/reminders", { text: "Water the plants" });
    expect(await (await send("PATCH", `/api/reminders/${reminder.id}`, { memberId: "ana" })).json()).toMatchObject({ text: "Water the plants", memberId: "ana" });
    expect(await (await send("PATCH", `/api/reminders/${reminder.id}`, { memberId: null })).json()).not.toHaveProperty("memberId");
    expect((await send("PATCH", "/api/reminders/missing", { memberId: null })).status).toBe(404);
  });

  it("edits a todo's words, and a reminder's words, effort and when it comes back", async () => {
    const todo = await post("/api/todos", { text: "Feed the fsh" });
    expect(((await (await send("PATCH", `/api/todos/${todo.id}`, { text: "Feed the fish" })).json()) as any).todo).toMatchObject({ text: "Feed the fish", done: false });
    expect((await send("PATCH", `/api/todos/${todo.id}`, { text: "" })).status).toBe(400);

    // The 15th is a Tuesday.
    const reminder = await post("/api/reminders", { text: "Water plants", effort: "easy" });
    const edit = async (change: unknown) => (await (await send("PATCH", `/api/reminders/${reminder.id}`, change)).json()) as any;
    expect(await edit({ text: "Water the plants", effort: "medium" })).toMatchObject({ text: "Water the plants", effort: "medium" });
    expect(await edit({ when: { weekdays: [5, 2] } })).toEqual({ id: reminder.id, text: "Water the plants", effort: "medium", weekdays: [2, 5], startsOn: "2026-12-15" });
    expect(await edit({ when: { everyDays: 3 } })).toEqual({ id: reminder.id, text: "Water the plants", effort: "medium", everyDays: 3 });
    expect(await edit({ when: { dueOn: "2026-12-20" } })).toEqual({ id: reminder.id, text: "Water the plants", effort: "medium", dueOn: "2026-12-20" });
    expect((await state()).reminders).toEqual([]);
    expect(await edit({ when: { once: true } })).toEqual({ id: reminder.id, text: "Water the plants", effort: "medium" });
    expect((await state()).reminders.map((r: any) => r.text)).toEqual(["Water the plants"]);
    // One way at a time, and only ways there are.
    expect((await send("PATCH", `/api/reminders/${reminder.id}`, { when: { dueOn: "2026-12-20", everyDays: 3 } })).status).toBe(400);
    expect((await send("PATCH", `/api/reminders/${reminder.id}`, { when: { weekdays: [] } })).status).toBe(400);
    expect((await send("PATCH", `/api/reminders/${reminder.id}`, { effort: "huge" })).status).toBe(400);
  });

  it("edits a routine, a book and a birthday", async () => {
    const routine = await post("/api/routines", { text: "Strech", punchesToComplete: 10 });
    await post(`/api/routines/${routine.id}/punch`);
    const edited = (await (await send("PATCH", `/api/routines/${routine.id}`, { text: "Stretch", punchesToComplete: 8 })).json()) as any;
    expect(edited).toMatchObject({ text: "Stretch", punchesToComplete: 8, punches: 1, punchedToday: true });
    // Never as few holes as are already punched.
    expect((await send("PATCH", `/api/routines/${routine.id}`, { punchesToComplete: 5 })).status).toBe(200);
    expect((await send("PATCH", `/api/routines/${routine.id}`, { punchesToComplete: 4 })).status).toBe(400);

    const book = await post("/api/books", { title: "Dune", chaptersTotal: 10, author: "Frank" });
    await post(`/api/books/${book.id}/chapter`);
    await post(`/api/books/${book.id}/chapter`);
    expect(await (await send("PATCH", `/api/books/${book.id}`, { title: "Dune Messiah", author: null, chaptersTotal: 20 })).json()).toEqual({
      id: book.id,
      title: "Dune Messiah",
      chaptersTotal: 20,
      chapterCurrent: 2,
    });
    expect((await send("PATCH", `/api/books/${book.id}`, { chaptersTotal: 1 })).status).toBe(400);
    expect(await (await send("PATCH", `/api/books/${book.id}`, { chaptersTotal: null })).json()).not.toHaveProperty("chaptersTotal");

    const birthday = await post("/api/birthdays", { name: "Vó", month: 2, day: 30 - 2, year: 1950 });
    await send("PATCH", `/api/birthdays/${birthday.id}`, { ideas: ["Scarf"] });
    expect(await (await send("PATCH", `/api/birthdays/${birthday.id}`, { name: "Vovó", month: 3, day: 1, year: null })).json()).toEqual({
      id: birthday.id,
      name: "Vovó",
      month: 3,
      day: 1,
      ideas: ["Scarf"],
    });
    expect((await send("PATCH", `/api/birthdays/${birthday.id}`, { month: 2, day: 30 })).status).toBe(400);
    expect((await send("PATCH", `/api/birthdays/${birthday.id}`, { month: 2 })).status).toBe(400);
  });

  it("sends the day back with a change, when asked, so the dashboard need not ask again", async () => {
    const added = (await (await send("POST", "/api/todos?with=state", { text: "Milk" })).json()) as any;
    expect(added.result).toMatchObject({ text: "Milk", done: false });
    expect(added.dayState).toEqual(await state());
    // A change that answers with nothing (a removal) still brings the day.
    const removed = await send("DELETE", `/api/todos/${added.result.id}?with=state`);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({ result: null, dayState: { todos: [] } });
    // Without asking, and when the change fails, nothing changes in the answer.
    expect(await post("/api/todos", { text: "Eggs" })).toMatchObject({ text: "Eggs" });
    const refused = await send("POST", "/api/todos?with=state", { text: "" });
    expect(refused.status).toBe(400);
    expect(await refused.json()).not.toHaveProperty("dayState");
  });

  it("fills the bar with four todos and awards one star that stays", async () => {
    const ids: string[] = [];
    for (const text of ["a", "b", "c", "d"]) ids.push((await post("/api/todos", { text })).id);

    let last: any;
    for (const id of ids) last = await (await send("PATCH", `/api/todos/${id}`, { done: true })).json();
    expect(last).toMatchObject({ energy: 100, progress: { stars: 1, starDays: ["2026-12-15"] } });

    await send("PATCH", `/api/todos/${ids[0]}`, { done: false });
    const after = await state();
    expect(after.energy).toBe(75);
    expect(after.progress.stars).toBe(1);

    await send("PATCH", `/api/todos/${ids[0]}`, { done: true });
    expect((await state()).progress.stars).toBe(1);
    // Finished tasks are counted for the frogs; un-finishing takes the count back.
    expect((await state()).progress.tasksDone).toBe(4);
    await send("PATCH", `/api/todos/${ids[1]}`, { done: false });
    expect((await state()).progress.tasksDone).toBe(3);
  });

  it("starts a fresh day after the morning reset, keeping stars", async () => {
    const { id } = await post("/api/todos", { text: "today only" });
    await send("PATCH", `/api/todos/${id}`, { done: true });
    expect((await state()).energy).toBe(25);

    clock = new Date("2026-12-16T15:00:00Z"); // 07:00 next day
    const next = await state();
    expect(next).toMatchObject({ day: "2026-12-16", todos: [], energy: 0 });
    expect((await send("PATCH", `/api/todos/${id}`, { done: false })).status).toBe(404);
  });

  it("keeps a todo until it is done or deleted, and counts it on the day it is done", async () => {
    const left = await post("/api/todos", { text: "call the plumber" });
    const dropped = await post("/api/todos", { text: "never mind" });
    expect((await state()).energy).toBe(0);

    clock = new Date("2026-12-17T18:00:00Z"); // two days later
    expect((await state()).todos.map((t: { text: string }) => t.text)).toEqual(["call the plumber", "never mind"]);
    expect((await send("DELETE", `/api/todos/${dropped.id}`)).status).toBe(204);
    const done = (await (await send("PATCH", `/api/todos/${left.id}`, { done: true })).json()) as any;
    expect(done.todo).toMatchObject({ done: true, day: "2026-12-17" });
    // The energy is for the day it was finished, and it can still be undone that day.
    expect(await state()).toMatchObject({ energy: 25, todos: [{ id: left.id, done: true }] });
    await send("PATCH", `/api/todos/${left.id}`, { done: false });
    expect(await state()).toMatchObject({ energy: 0, todos: [{ id: left.id, done: false }] });
    await send("PATCH", `/api/todos/${left.id}`, { done: true });

    clock = new Date("2026-12-18T18:00:00Z");
    expect((await state()).todos).toEqual([]);
  });

  it("brings a reminder back on fixed days of the week", async () => {
    // The 15th is a Tuesday. Tuesdays and Fridays, given out of order.
    const bins = await post("/api/reminders", { text: "Bins out", weekdays: [5, 2] });
    expect(bins).toMatchObject({ weekdays: [2, 5], startsOn: "2026-12-15" });
    expect((await state()).reminders.map((r: any) => r.text)).toEqual(["Bins out"]);
    await post(`/api/reminders/${bins.id}/complete`);
    expect((await state()).reminders).toEqual([]);

    clock = new Date("2026-12-17T18:00:00Z"); // Thursday
    expect((await state()).reminders).toEqual([]);
    clock = new Date("2026-12-19T18:00:00Z"); // Saturday: Friday's was missed, and it is still there
    expect((await state()).reminders.map((r: any) => r.text)).toEqual(["Bins out"]);
    await post(`/api/reminders/${bins.id}/complete`);
    expect((await state()).reminders).toEqual([]);

    // Only one way of repeating at a time, and only real days of the week.
    expect((await send("POST", "/api/reminders", { text: "x", weekdays: [1], everyDays: 3 })).status).toBe(400);
    expect((await send("POST", "/api/reminders", { text: "x", weekdays: [] })).status).toBe(400);
    expect((await send("POST", "/api/reminders", { text: "x", weekdays: [7] })).status).toBe(400);
    expect((await send("POST", "/api/reminders", { text: "x", weekdays: [1, 1] })).status).toBe(400);
  });

  it("handles one-off and recurring reminders", async () => {
    const later = await post("/api/reminders", { text: "Renew passport", dueOn: "2026-12-20", effort: "hard" });
    const chore = await post("/api/reminders", { text: "Recycling", everyDays: 7 });
    expect(chore.effort).toBe("easy");
    expect((await state()).reminders.map((r: any) => r.text)).toEqual(["Recycling"]);
    expect((await send("POST", `/api/reminders/${later.id}/complete`)).status).toBe(400);

    expect(await post(`/api/reminders/${chore.id}/complete`)).toMatchObject({
      energy: 10,
      progress: { tasksDone: 1 },
    });
    expect((await state()).reminders).toEqual([]);
    expect((await send("POST", `/api/reminders/${chore.id}/complete`)).status).toBe(400);

    clock = new Date("2026-12-22T18:00:00Z");
    expect((await state()).reminders.map((r: any) => r.text).sort()).toEqual(["Recycling", "Renew passport"]);
    expect(await post(`/api/reminders/${later.id}/complete`)).toMatchObject({ energy: 30 });
    expect((await (await app.request("/api/reminders")).json()) as any[]).toHaveLength(1);
  });

  it("punches a routine card once a day, and a full card fills the day's energy bar", async () => {
    expect((await send("POST", "/api/routines", { text: "Too short", punchesToComplete: 4 })).status).toBe(400);
    const { id } = await post("/api/routines", { text: "Meditate", punchesToComplete: 5 });

    expect(await post(`/api/routines/${id}/punch`)).toMatchObject({
      routine: { punches: 1, punchedToday: true, streak: 1 },
      completedCard: false,
      energy: 20,
    });
    expect((await send("POST", `/api/routines/${id}/punch`)).status).toBe(400);
    expect(await post(`/api/routines/${id}/unpunch`)).toMatchObject({
      routine: { punches: 0, punchedToday: false },
      energy: 0,
    });
    expect((await send("POST", `/api/routines/${id}/unpunch`)).status).toBe(400);

    let last: any;
    for (let i = 0; i < 5; i++) {
      clock = new Date(Date.UTC(2026, 11, 15 + i, 18));
      last = await post(`/api/routines/${id}/punch`);
    }
    expect(last).toMatchObject({
      routine: { punches: 0, cardsCompleted: 1, punchedToday: true, streak: 5 },
      completedCard: true,
      energy: 100,
      progress: { stars: 1, starDays: ["2026-12-19"] },
    });
    // A second card finished the same day brings nothing more: one star a day is the most there is.
    const other = await post("/api/routines", { text: "Stretch", punchesToComplete: 5 });
    for (let i = 0; i < 5; i++) {
      clock = new Date(Date.UTC(2026, 11, 15 + i, 18));
      last = await post(`/api/routines/${other.id}/punch`);
    }
    expect(last).toMatchObject({ completedCard: true, energy: 100, progress: { stars: 1 } });
    expect((await send("POST", `/api/routines/${id}/unpunch`)).status).toBe(400);

    expect((await post("/api/routines", { text: "Skin care" })).punchesToComplete).toBe(10);
  });

  it("announces birthdays up to a week ahead", async () => {
    await post("/api/birthdays", { name: "Grandma", month: 12, day: 20, year: 1950 });
    await post("/api/birthdays", { name: "Far away", month: 6, day: 1 });
    expect((await send("POST", "/api/birthdays", { name: "Nobody", month: 2, day: 30 })).status).toBe(400);
    // Gift ideas are kept with the birthday; an empty list takes them away.
    const [grandma] = (await (await send("GET", "/api/birthdays")).json()) as { id: string; name: string }[];
    const withIdeas = await send("PATCH", `/api/birthdays/${grandma!.id}`, { ideas: ["Scarf", "Tea set"] });
    expect(((await withIdeas.json()) as { ideas: string[] }).ideas).toEqual(["Scarf", "Tea set"]);
    expect(((await (await send("PATCH", `/api/birthdays/${grandma!.id}`, { ideas: [] })).json()) as object)).not.toHaveProperty("ideas");
    expect((await send("PATCH", "/api/birthdays/nobody", { ideas: ["x"] })).status).toBe(404);
    const { birthdays } = await state();
    expect(birthdays).toHaveLength(1);
    expect(birthdays[0]).toMatchObject({ date: "2026-12-20", daysAway: 5, turning: 76 });
  });

  it("finds birthdays in the calendars and adds the chosen ones, once", async () => {
    const look = async () => (await (await app.request("/api/birthdays/from-calendars")).json()) as any;
    expect(await look()).toEqual({ birthdays: [], failed: [] });
    const settings = await send("PUT", "/api/settings", {
      temperatureUnit: "celsius",
      calendars: [
        { name: "Family", url: "https://example.com/birthdays.ics" },
        { name: "Gone", url: "https://example.com/gone.ics" },
      ],
    });
    const kept = await post("/api/birthdays", { name: "Ana", month: 5, day: 2 });
    await send("PATCH", `/api/birthdays/${kept.id}`, { ideas: ["Scarf"] });
    const found = await look();
    // Only the calendars asked for are read.
    const [family, gone] = ((await settings.json()) as any).calendars;
    const only = async (id: string) => (await (await app.request(`/api/birthdays/from-calendars?calendar=${id}`)).json()) as any;
    expect(await only(family.id)).toEqual({ birthdays: found.birthdays, failed: [] });
    expect(await only(gone.id)).toEqual({ birthdays: [], failed: ["Gone"] });
    expect(await only("unknown")).toEqual({ birthdays: [], failed: [] });
    expect(found).toEqual({
      failed: ["Gone"],
      birthdays: [
        { name: "Léo", month: 2, day: 29, known: false },
        { name: "Ana Silva", month: 5, day: 2, known: true },
        // 3am in UTC is still the evening before at home.
        { name: "Vó", month: 7, day: 10, known: false },
        { name: "Bia", month: 9, day: 3, known: false },
      ],
    });
    const chosen = found.birthdays.map(({ known: _, ...birthday }: any) => birthday);
    expect(await post("/api/birthdays/import", { birthdays: chosen })).toEqual({ added: 3 });
    expect(await post("/api/birthdays/import", { birthdays: chosen })).toEqual({ added: 0 });
    const all = (await (await app.request("/api/birthdays")).json()) as any[];
    expect(all).toHaveLength(4);
    expect(all.find((b) => b.id === kept.id)).toEqual({ id: kept.id, name: "Ana", month: 5, day: 2, ideas: ["Scarf"] });
    expect((await send("POST", "/api/birthdays/import", { birthdays: [{ name: "X", month: 2, day: 30 }] })).status).toBe(400);
    expect((await look()).birthdays.every((b: any) => b.known)).toBe(true);
  });

  it("tracks book chapters and finishing with a rating", async () => {
    const { id } = await post("/api/books", { title: "Short book", chaptersTotal: 2 });
    expect(await post(`/api/books/${id}/chapter`)).toMatchObject({ book: { chapterCurrent: 1 }, energy: 15 });
    expect(await post(`/api/books/${id}/chapter`)).toMatchObject({ book: { chapterCurrent: 2 }, energy: 30 });
    expect((await send("POST", `/api/books/${id}/chapter`)).status).toBe(400);
    expect((await send("POST", `/api/books/${id}/finish`, { rating: 9 })).status).toBe(400);
    expect(await post(`/api/books/${id}/finish`, { rating: 4 })).toMatchObject({
      rating: 4,
      finishedOn: "2026-12-15",
    });
  });

  it("saves settings without ever sending calendar addresses back", async () => {
    expect(await (await app.request("/api/settings")).json()).toEqual({ temperatureUnit: "celsius", calendars: [] });
    expect(await (await app.request("/api/weather")).json()).toEqual({ weather: null });

    const saved = (await (
      await send("PUT", "/api/settings", {
        temperatureUnit: "fahrenheit",
        location: { name: "Monroe", latitude: 47.86, longitude: -121.97 },
        calendars: [{ name: "Family", url: "webcal://example.com/private-token/family.ics" }],
      })
    ).json()) as any;
    expect(saved.calendars).toEqual([{ id: expect.any(String), name: "Family", host: "example.com" }]);
    expect(JSON.stringify(saved)).not.toContain("private-token");

    // Renaming keeps the saved address; a new calendar needs one, and it must be a web address.
    const renamed = await send("PUT", "/api/settings", {
      temperatureUnit: "fahrenheit",
      location: null,
      calendars: [{ id: saved.calendars[0].id, name: "Home" }],
    });
    expect(((await renamed.json()) as any).calendars[0]).toMatchObject({ name: "Home", host: "example.com" });
    expect(((await (await app.request("/api/settings")).json()) as any).location).toBeUndefined();
    for (const calendars of [[{ name: "No address" }], [{ name: "Bad", url: "file:///etc/passwd" }]]) {
      expect((await send("PUT", "/api/settings", { temperatureUnit: "celsius", calendars })).status).toBe(400);
    }
  });

  it("serves events from the saved calendars and the weather for the saved place", async () => {
    await send("PUT", "/api/settings", {
      temperatureUnit: "fahrenheit",
      location: { name: "Monroe", latitude: 47.86, longitude: -121.97 },
      calendars: [
        { name: "Family", url: "https://example.com/family.ics" },
        { name: "Gone", url: "https://example.com/gone.ics" },
      ],
    });
    const events = (await (await app.request("/api/events?days=1")).json()) as any;
    expect(events).toMatchObject({ today: "2026-12-15", failed: ["Gone"] });
    expect(events.events.map((e: any) => e.title)).toEqual(["Swim class", "Dinner with friends"]);
    expect(((await (await app.request("/api/events")).json()) as any).events).toHaveLength(4);

    expect(await (await app.request("/api/weather")).json()).toMatchObject({
      weather: { temperature: 41.3, unit: "fahrenheit", condition: "rain" },
    });
  });

  it("saves the family and rejects bad input with a clear message", async () => {
    const family = [
      { id: "ana", name: "Ana", kind: "adult" },
      { id: "rex", name: "Rex", kind: "pet", character: "dog" },
    ];
    expect((await send("PUT", "/api/members", family)).status).toBe(200);
    expect((await state()).members).toEqual(family);
    expect((await send("PUT", "/api/members", [family[0], family[0]])).status).toBe(400);

    const bad = await send("POST", "/api/todos", { text: "   " });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ code: "invalid_input", params: { field: "text" } });
    const missing = await send("POST", "/api/routines/nope/punch");
    expect(await missing.json()).toMatchObject({ code: "not_found", params: { what: "routine" } });
    expect((await send("POST", "/api/todos")).status).toBe(400);
    expect((await send("POST", "/api/routines/nope/punch")).status).toBe(404);
    expect((await send("DELETE", "/api/todos/nope")).status).toBe(204);
  });

describe("energy and stars per person", () => {
  const family = [
    { id: "ana", name: "Ana", kind: "adult", character: "woman-bob", look: { skin: "#c68656", hair: "#282224" }, earnsStars: true },
    { id: "leo", name: "Leo", kind: "child", character: "boy-curly", earnsStars: true },
    { id: "rex", name: "Rex", kind: "pet", character: "dog" },
  ];
  const person = (s: any, id: string) => s.people.find((p: any) => p.memberId === id);

  it("gives each person a bar, counts shared things for everyone, and grows the farm with the slowest", async () => {
    // One star earned as a family before anyone had their own.
    for (let i = 0; i < 4; i++) await send("PATCH", `/api/todos/${(await post("/api/todos", { text: `t${i}` })).id}`, { done: true });
    expect((await state()).progress.stars).toBe(1);

    expect((await send("PUT", "/api/members", family)).status).toBe(200);
    let s = await state();
    expect(s.people.map((p: any) => p.memberId)).toEqual(["ana", "leo"]);
    // Everyone starts where the farm already was (1), and today's shared todos fill both bars for a second star.
    expect(s.farmStars).toBe(2);
    expect(person(s, "ana")).toMatchObject({ energy: 100, stars: 2 });

    clock = new Date("2026-12-16T18:00:00Z");
    const mine = await post("/api/todos", { text: "Ana's", memberId: "ana" });
    await send("PATCH", `/api/todos/${mine.id}`, { done: true });
    const shared = await post("/api/todos", { text: "Everyone's" });
    await send("PATCH", `/api/todos/${shared.id}`, { done: true });
    const chore = await post("/api/reminders", { text: "Trash", effort: "hard", memberId: "leo" });
    await post(`/api/reminders/${chore.id}/complete`);
    const book = await post("/api/books", { title: "Leo's book", memberId: "leo" });
    await post(`/api/books/${book.id}/chapter`);
    s = await state();
    expect(person(s, "ana").energy).toBe(50);
    expect(person(s, "leo").energy).toBe(25 + 30 + 15);

    // Ana fills her bar; the farm still waits for Leo.
    for (let i = 0; i < 2; i++) await send("PATCH", `/api/todos/${(await post("/api/todos", { text: `a${i}`, memberId: "ana" })).id}`, { done: true });
    s = await state();
    expect(person(s, "ana")).toMatchObject({ energy: 100, stars: 3 });
    expect(person(s, "leo").stars).toBe(2);
    expect(s.farmStars).toBe(2);
  });

  it("gives a routine card's star to its owner", async () => {
    await send("PUT", "/api/members", family);
    const routine = await post("/api/routines", { text: "Read", memberId: "leo", punchesToComplete: 5 });
    for (let d = 15; d < 20; d++) {
      clock = new Date(`2026-12-${d}T18:00:00Z`);
      await post(`/api/routines/${routine.id}/punch`);
    }
    const s = await state();
    expect(person(s, "leo").stars).toBe(1);
    expect(person(s, "ana").stars).toBe(0);
    expect(s.farmStars).toBe(0);
  });
});
});

describe("who the API answers", () => {
  const todoFrom = (headers: Record<string, string>, url = "/api/todos") =>
    app.request(url, { method: "POST", body: JSON.stringify({ text: "Buy milk" }), headers });

  it("refuses changes sent from another website, even ones a browser sends without asking first", async () => {
    const res = await todoFrom({ "content-type": "text/plain", origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "cross_site_request" });
    expect((await state()).todos).toEqual([]);

    expect((await todoFrom({ "content-type": "application/json", origin: "http://localhost" })).status).toBe(201);
    // Scripts and other programs send no origin; they reach the API like before.
    expect((await todoFrom({ "content-type": "application/json" })).status).toBe(201);
  });

  it("answers this computer, IP addresses and chosen names, and refuses any other name", async () => {
    const res = await app.request("http://attacker.example/api/members");
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "host_not_allowed", params: { host: "attacker.example" } });
    expect((await app.request("http://192.168.1.20:8787/api/members")).status).toBe(200);
    expect((await app.request("http://[::1]:8787/api/members")).status).toBe(200);
    expect((await app.request("http://family-pc:8787/api/members")).status).toBe(403);

    const named = createApp({ store: await FileStore.open(dir), allowedHosts: ["Family-PC"] });
    expect((await named.request("http://family-pc:8787/api/members")).status).toBe(200);
  });

  it("refuses request bodies over the size limit", async () => {
    const res = await send("POST", "/api/todos", { text: "x".repeat(2_000_000) });
    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({ code: "too_large" });
  });
});

describe("taps that arrive together", () => {
  const together = (count: number, method: string, path: (i: number) => string, json?: unknown) =>
    Promise.all(Array.from({ length: count }, (_, i) => send(method, path(i), json)));

  it("completes a reminder once", async () => {
    const reminder = await post("/api/reminders", { text: "Water plants" });
    const answers = await together(3, "POST", () => `/api/reminders/${reminder.id}/complete`);
    expect(answers.map((r) => r.status).sort()).toEqual([200, 404, 404]);
    expect((await state()).progress.tasksDone).toBe(1);
  });

  it("does not read more chapters than a book has", async () => {
    const book = await post("/api/books", { title: "Short book", chaptersTotal: 1 });
    const answers = await together(3, "POST", () => `/api/books/${book.id}/chapter`);
    expect(answers.map((r) => r.status).sort()).toEqual([200, 400, 400]);
  });

  it("counts every todo marked done", async () => {
    const todos = await Promise.all(Array.from({ length: 5 }, (_, i) => post("/api/todos", { text: `t${i}` })));
    await together(5, "PATCH", (i) => `/api/todos/${todos[i].id}`, { done: true });
    expect((await state()).progress.tasksDone).toBe(5);
  });
});

describe("an app behind a login", () => {
  it("leaves the host and same-site checks to whoever checked the caller", async () => {
    const dir2 = await mkdtemp(join(tmpdir(), "kinvila-api-"));
    const behindLogin = createApp({ store: await FileStore.open(dir2), callerChecked: true });
    const request = (target: ReturnType<typeof createApp>) =>
      target.request("https://example.supabase.co/api/todos", {
        method: "POST",
        body: JSON.stringify({ text: "From the hosted dashboard" }),
        headers: { "content-type": "application/json", origin: "https://kinvila.example" },
      });
    expect((await request(behindLogin)).status).toBe(201);
    expect((await request(app)).status).toBe(403);
    await rm(dir2, { recursive: true, force: true });
  });

  it("lets a family that finished the farm stay on it or start it over, and nobody before that", async () => {
    const dir2 = await mkdtemp(join(tmpdir(), "kinvila-api-"));
    const store = await FileStore.open(dir2);
    await store.saveMembers([{ id: "ana", name: "Ana", kind: "adult", earnsStars: true }, { id: "leo", name: "Leo", kind: "child", earnsStars: true }]);
    await store.saveProgress({ stars: 0, starDays: [], tasksDone: 30, members: { ana: { stars: 61, starDays: [] }, leo: { stars: 59, starDays: [] } } });
    const farm = createApp({ store, callerChecked: true });
    const choose = (target: ReturnType<typeof createApp>, json: unknown) =>
      target.request("http://localhost/api/farm/finish", { method: "POST", body: JSON.stringify(json), headers: { "content-type": "application/json" } });

    // The farm is where its slowest person is: 59 of 60.
    const early = await choose(farm, { choice: "restart", goal: 60 });
    expect(early.status).toBe(400);
    expect(await early.json()).toMatchObject({ code: "farm_not_complete" });
    expect((await choose(farm, { choice: "sell", goal: 60 })).status).toBe(400);

    await store.saveProgress({ ...(await store.getProgress()), members: { ana: { stars: 61, starDays: [] }, leo: { stars: 60, starDays: [] } } });
    // A free hosted farm stops at 12, so it is never finished.
    expect((await choose(createApp({ store, callerChecked: true, farmStarsLimit: 12 }), { choice: "restart", goal: 60 })).status).toBe(400);

    expect(await (await choose(farm, { choice: "keep", goal: 60 })).json()).toMatchObject({ farmKept: true, members: { ana: { stars: 61 } } });
    expect(await (await choose(farm, { choice: "restart", goal: 60 })).json()).toMatchObject({ tasksDone: 0, farmLaps: 1, members: { ana: { stars: 0 }, leo: { stars: 0 } } });
    const after = (await (await farm.request("http://localhost/api/state")).json()) as { farmStars: number; progress: { farmKept?: boolean } };
    expect(after.farmStars).toBe(0);
    expect(after.progress.farmKept).toBeUndefined();
    await rm(dir2, { recursive: true, force: true });
  });

  it("holds a family to the scene's own goal when it is known, whatever goal the request says", async () => {
    const dir2 = await mkdtemp(join(tmpdir(), "kinvila-api-"));
    const store = await FileStore.open(dir2);
    await store.saveProgress({ stars: 29, starDays: [], tasksDone: 0 });
    const farm = createApp({ store, callerChecked: true, sceneGoal: 30 });
    const finish = (json: unknown) =>
      farm.request("http://localhost/api/farm/finish", { method: "POST", body: JSON.stringify(json), headers: { "content-type": "application/json" } });
    const early = await finish({ choice: "restart", goal: 1 });
    expect(early.status).toBe(400);
    expect(await early.json()).toMatchObject({ code: "farm_not_complete" });
    expect(await store.getProgress()).toMatchObject({ stars: 29 });
    await store.saveProgress({ stars: 30, starDays: [], tasksDone: 0 });
    expect(await (await finish({ choice: "restart", goal: 30 })).json()).toMatchObject({ stars: 0, farmLaps: 1 });
    await rm(dir2, { recursive: true, force: true });
  });

  it("can stop the farm from growing past a number of stars, while people keep earning theirs", async () => {
    const dir2 = await mkdtemp(join(tmpdir(), "kinvila-api-"));
    const store = await FileStore.open(dir2);
    await store.saveProgress({ stars: 20, starDays: [], tasksDone: 0 });
    const read = async (target: ReturnType<typeof createApp>) => (await target.request("http://localhost/api/state")).json();
    expect(await read(createApp({ store, callerChecked: true, farmStarsLimit: 12 }))).toMatchObject({ farmStars: 12, farmLimit: 12, progress: { stars: 20 } });
    expect(await read(createApp({ store, callerChecked: true, farmStarsLimit: 30 }))).toMatchObject({ farmStars: 20, farmLimit: 30 });
    const free = (await read(createApp({ store, callerChecked: true }))) as { farmStars: number; farmLimit?: number };
    expect(free.farmStars).toBe(20);
    expect(free.farmLimit).toBeUndefined();
    await rm(dir2, { recursive: true, force: true });
  });
});
