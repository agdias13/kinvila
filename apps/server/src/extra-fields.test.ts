import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createApp } from "./app.ts";
import { FileStore } from "./file-store.ts";

/**
 * A request can carry more than the dashboard sends. Only the fields a route is meant to take are kept: nobody gets
 * stars, a finished card or an id of their choosing by adding them to a request.
 */
const EXTRA = {
  id: "chosen-id",
  role: "owner",
  isAdmin: true,
  plan: "paid",
  familyId: "another-family",
  stars: 999,
  tasksDone: 999,
  farmLaps: 999,
  punches: 9,
  completedDates: ["2020-01-01"],
  chapterCurrent: 999,
  startsOn: "2020-01-01",
  day: "2020-01-01",
};
const FORBIDDEN = ["chosen-id", "isAdmin", '"role"', '"plan"', "another-family", "999", "2020-01-01", '"punches":9', "farmLaps"];

/** What each route that reads a body is meant to be sent. `:id` is the item made by the POST just before it. */
const SENT: Record<string, object> = {
  "POST /api/todos": { text: "Water the plants" },
  "PATCH /api/todos/:id": { text: "Water the garden", done: true },
  "POST /api/reminders": { text: "Trash", weekdays: [2] },
  "PATCH /api/reminders/:id": { text: "Trash out" },
  "POST /api/routines": { text: "Stretch" },
  "PATCH /api/routines/:id": { text: "Stretch more" },
  "POST /api/birthdays": { name: "Bia", month: 3, day: 4 },
  "PATCH /api/birthdays/:id": { name: "Beatriz", month: 3, day: 5 },
  "POST /api/birthdays/import": { birthdays: [{ ...EXTRA, name: "Rui", month: 5, day: 6 }] },
  "POST /api/books": { title: "Momo" },
  "PATCH /api/books/:id": { title: "Momo!" },
  "POST /api/books/:id/finish": { rating: 5 },
  "PUT /api/settings": { temperatureUnit: "celsius", calendars: [] },
  "POST /api/farm/finish": { choice: "restart", goal: 100 },
};
/** These read no body, except the members, a list, which is sent on its own below. */
const NOT_SENT = ["PUT /api/members", "POST /api/reminders/:id/complete", "POST /api/routines/:id/punch", "POST /api/routines/:id/unpunch", "POST /api/books/:id/chapter"];

it("keeps only the fields each route is meant to take", async () => {
  const dir = await mkdtemp(join(tmpdir(), "kinvila-api-"));
  const app = createApp({ store: await FileStore.open(dir), timeZone: "UTC", now: () => new Date("2026-12-15T18:00:00Z"), callerChecked: true });

  // A new route that changes something has to be added here, with what it is meant to be sent.
  const changes = app.routes.filter((r) => ["POST", "PUT", "PATCH"].includes(r.method)).map((r) => `${r.method} ${r.path}`);
  expect([...new Set(changes)].sort()).toEqual([...Object.keys(SENT), ...NOT_SENT].sort());

  const send = (method: string, path: string, json: unknown) =>
    app.request(`http://localhost${path}`, { method, body: JSON.stringify(json), headers: { "content-type": "application/json" } });
  const clean = (what: string, value: unknown) => expect(FORBIDDEN.filter((word) => JSON.stringify(value).includes(word)), what).toEqual([]);

  const members = await send("PUT", "/api/members", [{ ...EXTRA, id: "ana", name: "Ana", kind: "adult", earnsStars: true }]);
  expect(members.status).toBe(200);
  clean("PUT /api/members", await members.json());

  let id = "";
  for (const [route, json] of Object.entries(SENT)) {
    const [method, path] = route.split(" ") as [string, string];
    const answer = await send(method, path.replace(":id", id), { ...EXTRA, ...json });
    expect(answer.ok, route).toBe(route !== "POST /api/farm/finish");
    const body = (await answer.json()) as { id?: string };
    clean(route, body);
    if (method === "POST" && body.id) id = body.id;
  }

  // And nothing of it was kept.
  for (const path of ["/api/state", "/api/members", "/api/todos", "/api/reminders", "/api/routines", "/api/birthdays", "/api/books", "/api/settings"]) {
    clean(path, await (await app.request(`http://localhost${path}`)).json());
  }
  await rm(dir, { recursive: true, force: true });
});
