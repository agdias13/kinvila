import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  activityFor,
  awardMemberStar,
  awardStar,
  completeReminder,
  countTask,
  ENERGY_MAX,
  energyFor,
  farmStars,
  keepFarm,
  restartFarm,
  isDue,
  isValidMonthDay,
  MAX_PUNCHES_TO_COMPLETE,
  MIN_PUNCHES_TO_COMPLETE,
  newRoutine,
  punch,
  punchedToday,
  starEarners,
  streak,
  unpunch,
  upcomingBirthdays,
  welcomeEarners,
  type Birthday,
  type Book,
  type DataStore,
  type CalendarSource,
  type DayState,
  type EnergyStatus,
  type IsoDate,
  type PublicSettings,
  type Reminder,
  type Routine,
  type Settings,
  type Todo,
} from "@kinvila/core";
import { sameBirthday } from "./birthday-titles.ts";
import { CalendarReader, feedUrl } from "./calendar.ts";
import { dayIn } from "./clock.ts";
import { WeatherReader } from "./weather.ts";

export interface AppOptions {
  store: DataStore;
  /** IANA timezone of the family, e.g. "America/Los_Angeles". Defaults to the server's. */
  timeZone?: string;
  now?: () => Date;
  /** How the server reaches calendars and the weather service; replaced in tests. */
  fetch?: typeof fetch;
  /**
   * Names, besides `localhost` and IP addresses, that the dashboard may be
   * opened at, such as "kinvila.local". Any other name is refused, so a web
   * page cannot reach this server by pointing its own name at it.
   */
  allowedHosts?: string[];
  /**
   * Set when whoever runs this app has already checked who is calling, with a
   * login. The host and same-site checks stand in for a login, so they are
   * skipped then.
   */
  callerChecked?: boolean;
  /** Stops the farm from growing past this many stars, for whoever runs Kinvila with plans. People keep earning their own stars. */
  farmStarsLimit?: number;
  /**
   * The stars that complete the scene, when whoever runs this app knows the scene. It is then what a family is held to
   * before it can finish, and what the dashboard says it saw does not count.
   */
  sceneGoal?: number;
}

/** The largest request body the API reads. */
const BODY_MAX_BYTES = 1_000_000;

/** Requests that only wait on other websites and change nothing, so they need not wait their turn. */
const OUTSIDE_READS = new Set(["/api/events", "/api/weather", "/api/places"]);

/** How many days of events the dashboard can ask for. */
const EVENT_DAYS_DEFAULT = 10;
const EVENT_DAYS_MAX = 31;

/** How far ahead the dashboard announces birthdays. */
const BIRTHDAY_LOOKAHEAD_DAYS = 7;

const text = z.string().trim().min(1).max(200);
const memberId = z.string().min(1).max(64).optional();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);

const newBirthday = z
  .object({
    name: text,
    month: z.number().int(),
    day: z.number().int(),
    year: z.number().int().min(1900).max(2100).optional(),
  })
  .refine((b) => isValidMonthDay(b.month, b.day), "That month and day do not exist");

const schemas = {
  members: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        name: text,
        kind: z.enum(["adult", "child", "pet"]),
        character: z.string().max(100).optional(),
        look: z.object({ skin: color, hair: color }).optional(),
        earnsStars: z.boolean().optional(),
      }),
    )
    .max(20),
  newTodo: z.object({ text, memberId }),
  // `memberId` null makes it everyone's.
  todoPatch: z.object({ text: text.optional(), done: z.boolean().optional(), memberId: memberId.unwrap().nullable().optional() }),
  /** Anything about a reminder can change after it is made; `when` replaces how it comes back. */
  reminderPatch: z.object({
    text: text.optional(),
    effort: z.enum(["easy", "medium", "hard"]).optional(),
    memberId: memberId.unwrap().nullable().optional(),
    when: z
      .union([
        z.object({ once: z.literal(true) }).strict(),
        z.object({ dueOn: isoDate }).strict(),
        z.object({ everyDays: z.number().int().min(1).max(366) }).strict(),
        z.object({ weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine((days) => new Set(days).size === days.length, "Each day of the week once").transform((days) => [...days].sort((a, b) => a - b)) }).strict(),
      ])
      .optional(),
  }),
  newReminder: z
    .object({
      text,
      effort: z.enum(["easy", "medium", "hard"]).default("easy"),
      memberId,
      dueOn: isoDate.optional(),
      everyDays: z.number().int().min(1).max(366).optional(),
      // Days of the week, 0 for Sunday to 6 for Saturday, each once.
      weekdays: z
        .array(z.number().int().min(0).max(6))
        .min(1)
        .max(7)
        .refine((days) => new Set(days).size === days.length, "Each day of the week once")
        .transform((days) => [...days].sort((a, b) => a - b))
        .optional(),
    })
    .refine((r) => [r.dueOn, r.everyDays, r.weekdays].filter((way) => way !== undefined).length <= 1, "Use only one of dueOn, everyDays and weekdays"),
  newRoutine: z.object({ text, memberId, punchesToComplete: z.number().int().min(MIN_PUNCHES_TO_COMPLETE).max(MAX_PUNCHES_TO_COMPLETE).optional() }),
  newBirthday,
  /** Several at once, as they come from a calendar. */
  newBirthdays: z.object({ birthdays: z.array(newBirthday).min(1).max(500) }),
  /** The gift ideas, and anything else about the birthday, can change after it is added. */
  birthdayPatch: z
    .object({
      ideas: z.array(text).max(50).optional(),
      name: text.optional(),
      month: z.number().int().optional(),
      day: z.number().int().optional(),
      year: z.number().int().min(1900).max(2100).nullable().optional(),
    })
    .refine((b) => (b.month === undefined) === (b.day === undefined), "Month and day go together")
    .refine((b) => b.month === undefined || isValidMonthDay(b.month, b.day!), "That month and day do not exist"),
  routinePatch: z.object({ text: text.optional(), punchesToComplete: z.number().int().min(MIN_PUNCHES_TO_COMPLETE).max(MAX_PUNCHES_TO_COMPLETE).optional() }),
  bookPatch: z.object({ title: text.optional(), author: text.nullable().optional(), chaptersTotal: z.number().int().min(1).max(2000).nullable().optional() }),
  newBook: z.object({
    title: text,
    author: text.optional(),
    chaptersTotal: z.number().int().min(1).max(2000).optional(),
    memberId,
  }),
  finishBook: z.object({ rating: z.number().int().min(1).max(5) }),
  farmChoice: z.object({ choice: z.enum(["keep", "restart"]), goal: z.number().int().min(1).max(100000) }),
  settings: z.object({
    location: z
      .object({
        name: text,
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      })
      .nullable()
      .optional(),
    temperatureUnit: z.enum(["celsius", "fahrenheit"]),
    calendars: z
      .array(
        z.object({
          id: z.string().min(1).max(64).optional(),
          name: text,
          /** Left out to keep the address already saved for this calendar. */
          url: z.string().trim().min(1).max(2000).optional(),
        }),
      )
      .max(10),
  }),
};

function publicSettings(settings: Settings): PublicSettings {
  return {
    ...settings,
    calendars: settings.calendars.map((c) => ({
      id: c.id,
      name: c.name,
      host: feedUrl(c.url)?.host ?? "",
    })),
  };
}

/**
 * What can go wrong with a request. The dashboard shows its own text for each
 * code, in the family's language; the message is for people reading the API.
 */
export type ErrorCode =
  | "invalid_json"
  | "invalid_input"
  | "not_found"
  | "duplicate_member"
  | "calendar_needs_address"
  | "calendar_invalid_address"
  | "weather_unreachable"
  | "places_unreachable"
  | "reminder_not_due"
  | "routine_already_punched"
  | "routine_nothing_to_undo"
  | "book_finished"
  | "book_all_read"
  | "farm_not_complete"
  | "host_not_allowed"
  | "cross_site_request"
  | "too_large"
  | "server_error";

class HttpError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 413 | 502,
    readonly code: ErrorCode,
    message: string,
    /** Details the dashboard can put in its own text, such as a name. */
    readonly params: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function body<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, "invalid_json", "The request body must be JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    throw new HttpError(400, "invalid_input", `${where}${issue?.message ?? "Invalid request"}`, { field: issue?.path.join(".") ?? "" });
  }
  return parsed.data;
}

/** A new owner for a todo or a reminder: one of the people (not a pet), or nobody, which makes it everyone's. */
async function ownerFor(store: DataStore, memberId: string | null): Promise<string | null> {
  if (memberId === null) return null;
  const member = (await store.getMembers()).find((m) => m.id === memberId && m.kind !== "pet");
  return found(member, "Member").id;
}

/** The item with its owner set; without one it is everyone's. */
function ownedBy<T extends { memberId?: string | undefined }>(item: T, memberId: string | null): T {
  const { memberId: _, ...rest } = item;
  return (memberId === null ? rest : { ...rest, memberId }) as T;
}

function found<T>(item: T | undefined, what: string): T {
  if (item === undefined) throw new HttpError(404, "not_found", `${what} not found`, { what: what.toLowerCase() });
  return item;
}

/** A day log's owner list, padded for entries written before owners were recorded. */
function owners(list: (string | null)[] | undefined, length: number): (string | null)[] {
  return Array.from({ length }, (_, i) => list?.[i] ?? null);
}

function withToday(routine: Routine, day: IsoDate) {
  return {
    ...routine,
    punchedToday: punchedToday(routine, day),
    streak: streak(routine, day),
  };
}

/** Whether a host name is one this server answers to: this computer, an IP address, or a name the family chose. */
function hostAllowed(hostname: string, allowedHosts: string[]): boolean {
  const name = hostname.toLowerCase().replace(/^\[(.*)\]$/, "$1");
  return name === "localhost" || name.endsWith(".localhost") || isIP(name) !== 0 || allowedHosts.includes(name);
}

export function createApp({ store, timeZone, now = () => new Date(), fetch: fetcher = fetch, allowedHosts = [], callerChecked = false, farmStarsLimit, sceneGoal }: AppOptions) {
  const app = new Hono();
  const calendars = new CalendarReader(fetcher, now);
  const weather = new WeatherReader(fetcher, now);
  const today = (): IsoDate => dayIn(timeZone, now());

  /**
   * Recomputes today's energy and records a star the first time a bar fills:
   * one bar per star earner, or the family's shared bar while there are none.
   */
  async function energyToday(day: IsoDate): Promise<EnergyStatus> {
    const [todos, routines, log, progress, members] = await Promise.all([
      store.getTodos(day),
      store.getRoutines(),
      store.getDayLog(day),
      store.getProgress(),
      store.getMembers(),
    ]);
    const earners = starEarners(members);
    const shared = activityFor(day, todos, routines, log);
    let updated = earners.length === 0 ? awardStar(progress, day, shared) : welcomeEarners(progress, members);
    const energies = new Map<string, number>();
    for (const member of earners) {
      const activity = activityFor(day, todos, routines, log, member.id);
      energies.set(member.id, energyFor(activity));
      updated = awardMemberStar(updated, member.id, day, activity);
    }
    if (updated !== progress) await store.saveProgress(updated);
    return {
      energy: energyFor(shared),
      energyMax: ENERGY_MAX,
      progress: updated,
      people: earners.map((m) => ({ memberId: m.id, energy: energies.get(m.id)!, stars: updated.members?.[m.id]?.stars ?? 0 })),
      farmStars: Math.min(farmStars(updated, members), farmStarsLimit ?? Infinity),
      ...(farmStarsLimit === undefined ? {} : { farmLimit: farmStarsLimit }),
    };
  }

  app.onError((error, c) => {
    if (error instanceof HttpError) return c.json({ error: error.message, code: error.code, params: error.params }, error.status);
    console.error(error);
    return c.json({ error: "Something went wrong on the server", code: "server_error" satisfies ErrorCode, params: {} }, 500);
  });

  const knownHosts = allowedHosts.map((h) => h.trim().toLowerCase()).filter(Boolean);

  /**
   * The API has no login, so it only answers requests the family's own
   * dashboard could have made: addressed to a host it knows, and, when a
   * browser says which page sent them, sent from that same address.
   */
  app.use("/api/*", async (c, next) => {
    if (callerChecked) return next();
    const url = new URL(c.req.url);
    if (!hostAllowed(url.hostname, knownHosts)) {
      throw new HttpError(403, "host_not_allowed", `This server does not answer to "${url.hostname}"; add it to KINVILA_ALLOWED_HOSTS`, { host: url.hostname });
    }
    const origin = c.req.header("origin");
    if (origin !== undefined && !["GET", "HEAD", "OPTIONS"].includes(c.req.method) && URL.parse(origin)?.host !== url.host) {
      throw new HttpError(403, "cross_site_request", "Changes can only come from the dashboard itself");
    }
    await next();
  });

  app.use(
    "/api/*",
    bodyLimit({
      maxSize: BODY_MAX_BYTES,
      onError: () => {
        throw new HttpError(413, "too_large", "The request is too large");
      },
    }),
  );

  /**
   * Handlers read the data, check it, then write it back. Taking requests one
   * at a time keeps a double tap from passing the same check twice, or one
   * write from undoing another.
   */
  let turn: Promise<unknown> = Promise.resolve();
  app.use("/api/*", async (c, next) => {
    if (c.req.method === "GET" && OUTSIDE_READS.has(c.req.path)) return next();
    const mine = turn.then(() => next());
    turn = mine.catch(() => undefined);
    await mine;
  });

  /**
   * A change sent with `?with=state` gets back what it would have, as `result`, together with everything the
   * dashboard needs for today, as `dayState`: the dashboard then shows the change without asking again. It is read
   * in the same turn as the change, so nothing slips in between.
   */
  app.use("/api/*", async (c, next) => {
    await next();
    if (c.req.method === "GET" || c.req.query("with") !== "state" || !c.res.ok) return;
    const json = (c.res.headers.get("content-type") ?? "").includes("application/json");
    if (c.res.status !== 204 && !json) return;
    const result: unknown = c.res.status === 204 ? null : await c.res.clone().json();
    c.res = c.json({ result, dayState: await dayState() }, c.res.status === 204 ? 200 : (c.res.status as 200 | 201));
  });

  app.get("/api/health", (c) => c.json({ ok: true, name: "kinvila" }));

  /** Everything the dashboard needs for today, in one request. */
  app.get("/api/state", async (c) => c.json(await dayState()));

  async function dayState(): Promise<DayState> {
    const day = today();
    const [members, todos, reminders, routines, birthdays, books, status] = await Promise.all([
      store.getMembers(),
      store.getTodos(day),
      store.getReminders(),
      store.getRoutines(),
      store.getBirthdays(),
      store.getBooks(),
      energyToday(day),
    ]);
    const state: DayState = {
      day,
      members,
      todos,
      reminders: reminders.filter((r) => isDue(r, day)),
      routines: routines.map((r) => withToday(r, day)),
      birthdays: upcomingBirthdays(birthdays, day, BIRTHDAY_LOOKAHEAD_DAYS),
      books,
      ...status,
    };
    return state;
  }

  // ----- settings -----
  app.get("/api/settings", async (c) => c.json(publicSettings(await store.getSettings())));
  app.put("/api/settings", async (c) => {
    const input = await body(c, schemas.settings);
    const current = await store.getSettings();
    const saved: CalendarSource[] = input.calendars.map((calendar) => {
      const existing = current.calendars.find((x) => x.id === calendar.id);
      const url = calendar.url ?? existing?.url;
      if (!url) throw new HttpError(400, "calendar_needs_address", `"${calendar.name}" needs a calendar address`, { name: calendar.name });
      if (!feedUrl(url)) throw new HttpError(400, "calendar_invalid_address", `"${calendar.name}" does not have a valid web address`, { name: calendar.name });
      return { id: existing?.id ?? randomUUID(), name: calendar.name, url };
    });
    const settings: Settings = {
      temperatureUnit: input.temperatureUnit,
      calendars: saved,
      ...(input.location ? { location: input.location } : {}),
    };
    await store.saveSettings(settings);
    return c.json(publicSettings(settings));
  });

  // ----- calendar events -----
  app.get("/api/events", async (c) => {
    const asked = Number(c.req.query("days") ?? EVENT_DAYS_DEFAULT);
    const days = Number.isInteger(asked) ? Math.min(Math.max(asked, 1), EVENT_DAYS_MAX) : EVENT_DAYS_DEFAULT;
    const { calendars: sources } = await store.getSettings();
    return c.json(await calendars.events(sources, timeZone, days));
  });

  // ----- weather -----
  /** The weather where the family lives, or `null` until a location is chosen. */
  app.get("/api/weather", async (c) => {
    const settings = await store.getSettings();
    if (!settings.location) return c.json({ weather: null });
    try {
      return c.json({ weather: await weather.current(settings.location, settings.temperatureUnit) });
    } catch {
      throw new HttpError(502, "weather_unreachable", "The weather service could not be reached");
    }
  });
  app.get("/api/places", async (c) => {
    const query = (c.req.query("q") ?? "").trim();
    if (query.length < 2) return c.json([]);
    try {
      return c.json(await weather.searchPlaces(query.slice(0, 100)));
    } catch {
      throw new HttpError(502, "places_unreachable", "The place search could not be reached");
    }
  });

  // ----- the finished farm -----
  // The scene and what it takes to finish it are the dashboard's to know, so it
  // says the goal it saw; the stars are checked here against it. Behind a login,
  // `sceneGoal` says it instead, so nobody can finish early by sending a lower one.
  app.post("/api/farm/finish", async (c) => {
    const { choice, goal } = await body(c, schemas.farmChoice);
    const [progress, members] = await Promise.all([store.getProgress(), store.getMembers()]);
    const grown = Math.min(farmStars(progress, members), farmStarsLimit ?? Infinity);
    if (grown < (sceneGoal ?? goal)) throw new HttpError(400, "farm_not_complete", "The farm is not complete yet");
    const next = choice === "restart" ? restartFarm(progress) : keepFarm(progress);
    await store.saveProgress(next);
    return c.json(next);
  });

  // ----- members -----
  app.get("/api/members", async (c) => c.json(await store.getMembers()));
  app.put("/api/members", async (c) => {
    const members = await body(c, schemas.members);
    if (new Set(members.map((m) => m.id)).size !== members.length) {
      throw new HttpError(400, "duplicate_member", "Two members have the same id");
    }
    await store.saveMembers(members);
    // Someone who starts earning stars begins where the farm already is.
    const progress = await store.getProgress();
    const welcomed = welcomeEarners(progress, members);
    if (welcomed !== progress) await store.saveProgress(welcomed);
    return c.json(members);
  });

  // ----- todos (what is still to do, and what was finished today) -----
  app.get("/api/todos", async (c) => c.json(await store.getTodos(today())));
  app.post("/api/todos", async (c) => {
    const input = await body(c, schemas.newTodo);
    const todo: Todo = { id: randomUUID(), done: false, day: today(), addedAt: new Date().toISOString(), ...input };
    await store.saveTodo(todo);
    return c.json(todo, 201);
  });
  app.patch("/api/todos/:id", async (c) => {
    const patch = await body(c, schemas.todoPatch);
    const day = today();
    const current = found(
      (await store.getTodos(day)).find((t) => t.id === c.req.param("id")),
      "Todo",
    );
    const owned = patch.memberId === undefined ? current : ownedBy(current, await ownerFor(store, patch.memberId));
    const todo: Todo = {
      ...owned,
      ...(patch.text !== undefined ? { text: patch.text } : {}),
      ...(patch.done !== undefined ? { done: patch.done } : {}),
      // A todo left from an earlier day belongs to the day it is finished on.
      ...(patch.done === true ? { day } : {}),
    };
    await store.saveTodo(todo);
    if (todo.done !== current.done) {
      await store.saveProgress(countTask(await store.getProgress(), todo.done ? 1 : -1));
    }
    return c.json({ todo, ...(await energyToday(day)) });
  });
  app.delete("/api/todos/:id", async (c) => {
    await store.deleteTodo(c.req.param("id"));
    return c.body(null, 204);
  });

  // ----- reminders -----
  app.get("/api/reminders", async (c) => c.json(await store.getReminders()));
  app.post("/api/reminders", async (c) => {
    const input = await body(c, schemas.newReminder);
    // One for days of the week can be due from the day it is added, not for the days before.
    const reminder: Reminder = { id: randomUUID(), ...input, ...(input.weekdays ? { startsOn: today() } : {}) };
    await store.saveReminder(reminder);
    return c.json(reminder, 201);
  });
  app.post("/api/reminders/:id/complete", async (c) => {
    const day = today();
    const reminder = found(
      (await store.getReminders()).find((r) => r.id === c.req.param("id")),
      "Reminder",
    );
    if (!isDue(reminder, day)) throw new HttpError(400, "reminder_not_due", "This reminder is not due yet");
    const next = completeReminder(reminder, day);
    if (next) await store.saveReminder(next);
    else await store.deleteReminder(reminder.id);
    const log = await store.getDayLog(day);
    await store.saveDayLog({
      ...log,
      remindersDone: [...log.remindersDone, reminder.effort],
      reminderOwners: [...owners(log.reminderOwners, log.remindersDone.length), reminder.memberId ?? null],
    });
    await store.saveProgress(countTask(await store.getProgress(), 1));
    return c.json(await energyToday(day));
  });
  // A reminder can be changed after it is made: its words, effort, whose it is and when it comes back.
  app.patch("/api/reminders/:id", async (c) => {
    const patch = await body(c, schemas.reminderPatch);
    const current = found(
      (await store.getReminders()).find((r) => r.id === c.req.param("id")),
      "Reminder",
    );
    const owned = patch.memberId === undefined ? current : ownedBy(current, await ownerFor(store, patch.memberId));
    let reminder: Reminder = {
      ...owned,
      ...(patch.text !== undefined ? { text: patch.text } : {}),
      ...(patch.effort !== undefined ? { effort: patch.effort } : {}),
    };
    if (patch.when) {
      const { dueOn: _dueOn, everyDays: _everyDays, weekdays: _weekdays, startsOn, ...rest } = reminder;
      const when = patch.when;
      reminder = {
        ...rest,
        ...("dueOn" in when ? { dueOn: when.dueOn } : {}),
        ...("everyDays" in when ? { everyDays: when.everyDays } : {}),
        // Days of the week count from the day they were first set, never from before.
        ...("weekdays" in when ? { weekdays: when.weekdays, startsOn: current.weekdays && startsOn ? startsOn : today() } : {}),
      };
    }
    await store.saveReminder(reminder);
    return c.json(reminder);
  });
  app.delete("/api/reminders/:id", async (c) => {
    await store.deleteReminder(c.req.param("id"));
    return c.body(null, 204);
  });

  // ----- routines (punch cards) -----
  app.get("/api/routines", async (c) => c.json(await store.getRoutines()));
  app.post("/api/routines", async (c) => {
    const routine = newRoutine({ id: randomUUID(), ...(await body(c, schemas.newRoutine)) });
    await store.saveRoutine(routine);
    return c.json(routine, 201);
  });
  /** Punches today's hole (one a day). Filling the card earns a star and starts a new card. */
  app.post("/api/routines/:id/punch", async (c) => {
    const day = today();
    const current = found(
      (await store.getRoutines()).find((r) => r.id === c.req.param("id")),
      "Routine",
    );
    if (punchedToday(current, day)) throw new HttpError(400, "routine_already_punched", "This routine is already punched today");
    const { routine, completedCard } = punch(current, day);
    await store.saveRoutine(routine);
    // A full card fills the day's energy bar for whoever the routine belongs to (everyone, when it is shared),
    // which earns the day's star if it was not earned yet.
    return c.json({ routine: withToday(routine, day), completedCard, ...(await energyToday(day)) });
  });
  /** Takes back today's punch, unless it completed a card. */
  app.post("/api/routines/:id/unpunch", async (c) => {
    const day = today();
    const current = found(
      (await store.getRoutines()).find((r) => r.id === c.req.param("id")),
      "Routine",
    );
    const routine = unpunch(current, day);
    if (!routine) throw new HttpError(400, "routine_nothing_to_undo", "There is no punch from today to undo");
    await store.saveRoutine(routine);
    return c.json({ routine: withToday(routine, day), ...(await energyToday(day)) });
  });
  /** A routine's words, and how many holes its card has (never as few as are already punched). */
  app.patch("/api/routines/:id", async (c) => {
    const patch = await body(c, schemas.routinePatch);
    const current = found(
      (await store.getRoutines()).find((r) => r.id === c.req.param("id")),
      "Routine",
    );
    if (patch.punchesToComplete !== undefined && patch.punchesToComplete <= current.punches) {
      throw new HttpError(400, "invalid_input", "The card already has that many holes punched", { field: "punchesToComplete" });
    }
    const routine = {
      ...current,
      ...(patch.text !== undefined ? { text: patch.text } : {}),
      ...(patch.punchesToComplete !== undefined ? { punchesToComplete: patch.punchesToComplete } : {}),
    };
    await store.saveRoutine(routine);
    return c.json(withToday(routine, today()));
  });
  app.delete("/api/routines/:id", async (c) => {
    await store.deleteRoutine(c.req.param("id"));
    return c.body(null, 204);
  });

  // ----- birthdays -----
  app.get("/api/birthdays", async (c) => c.json(await store.getBirthdays()));
  app.post("/api/birthdays", async (c) => {
    const birthday: Birthday = { id: randomUUID(), ...(await body(c, schemas.newBirthday)) };
    await store.saveBirthday(birthday);
    return c.json(birthday, 201);
  });
  /** The birthdays in the calendars asked for (`?calendar=id`, repeated), or in all of them, for the family to choose from. Nothing is saved. */
  app.get("/api/birthdays/from-calendars", async (c) => {
    const [{ calendars: sources }, saved] = await Promise.all([store.getSettings(), store.getBirthdays()]);
    const asked = c.req.queries("calendar");
    const wanted = asked ? sources.filter((s) => asked.includes(s.id)) : sources;
    return c.json(await calendars.birthdays(wanted, timeZone, saved));
  });
  /** Adds the chosen ones. One that is already on the list is left as it is, with its gift ideas. */
  app.post("/api/birthdays/import", async (c) => {
    const { birthdays } = await body(c, schemas.newBirthdays);
    const saved = await store.getBirthdays();
    const added: Birthday[] = [];
    for (const wanted of birthdays) {
      if ([...saved, ...added].some((b) => sameBirthday(b, wanted))) continue;
      const birthday: Birthday = { id: randomUUID(), ...wanted };
      await store.saveBirthday(birthday);
      added.push(birthday);
    }
    return c.json({ added: added.length }, 201);
  });
  app.patch("/api/birthdays/:id", async (c) => {
    const { ideas, name, month, day, year } = await body(c, schemas.birthdayPatch);
    const birthday = found((await store.getBirthdays()).find((b) => b.id === c.req.param("id")), "Birthday");
    const next: Birthday = {
      ...birthday,
      ...(ideas !== undefined ? { ideas } : {}),
      ...(name !== undefined ? { name } : {}),
      ...(month !== undefined && day !== undefined ? { month, day } : {}),
      ...(year !== undefined && year !== null ? { year } : {}),
    };
    if (year === null) delete next.year;
    if (next.ideas?.length === 0) delete next.ideas;
    await store.saveBirthday(next);
    return c.json(next);
  });
  app.delete("/api/birthdays/:id", async (c) => {
    await store.deleteBirthday(c.req.param("id"));
    return c.body(null, 204);
  });

  // ----- books -----
  app.get("/api/books", async (c) => c.json(await store.getBooks()));
  app.post("/api/books", async (c) => {
    const book: Book = { id: randomUUID(), chapterCurrent: 0, ...(await body(c, schemas.newBook)) };
    await store.saveBook(book);
    return c.json(book, 201);
  });
  /** Logs one more chapter read today. */
  app.post("/api/books/:id/chapter", async (c) => {
    const day = today();
    const current = found(
      (await store.getBooks()).find((b) => b.id === c.req.param("id")),
      "Book",
    );
    if (current.finishedOn) throw new HttpError(400, "book_finished", "This book is already finished");
    if (current.chaptersTotal !== undefined && current.chapterCurrent >= current.chaptersTotal) {
      throw new HttpError(400, "book_all_read", "All chapters are already read; finish the book with a rating");
    }
    const book: Book = { ...current, chapterCurrent: current.chapterCurrent + 1 };
    await store.saveBook(book);
    const log = await store.getDayLog(day);
    await store.saveDayLog({
      ...log,
      chaptersRead: log.chaptersRead + 1,
      chapterOwners: [...owners(log.chapterOwners, log.chaptersRead), book.memberId ?? null],
    });
    return c.json({ book, ...(await energyToday(day)) });
  });
  app.post("/api/books/:id/finish", async (c) => {
    const { rating } = await body(c, schemas.finishBook);
    const current = found(
      (await store.getBooks()).find((b) => b.id === c.req.param("id")),
      "Book",
    );
    const book: Book = { ...current, rating, finishedOn: current.finishedOn ?? today() };
    await store.saveBook(book);
    return c.json(book);
  });
  /** A book's title, author and how many chapters it has (never fewer than are already read). */
  app.patch("/api/books/:id", async (c) => {
    const patch = await body(c, schemas.bookPatch);
    const current = found(
      (await store.getBooks()).find((b) => b.id === c.req.param("id")),
      "Book",
    );
    if (patch.chaptersTotal != null && patch.chaptersTotal < current.chapterCurrent) {
      throw new HttpError(400, "invalid_input", "More chapters are already read", { field: "chaptersTotal" });
    }
    const book: Book = {
      ...current,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.author != null ? { author: patch.author } : {}),
      ...(patch.chaptersTotal != null ? { chaptersTotal: patch.chaptersTotal } : {}),
    };
    if (patch.author === null) delete book.author;
    if (patch.chaptersTotal === null) delete book.chaptersTotal;
    await store.saveBook(book);
    return c.json(book);
  });
  app.delete("/api/books/:id", async (c) => {
    await store.deleteBook(c.req.param("id"));
    return c.body(null, 204);
  });

  return app;
}
