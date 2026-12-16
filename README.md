# Kinvila

A cozy, gamified family dashboard. Everyday things your family gets done
(todos, routines, reminders, a chapter of a book) fill an energy bar, earn
stars, and grow a little village over time.

> **Status: early development.** The self-hosted server works, and the
> dashboard shows a farm you can look around: drag to move, zoom in and out,
> watch the family stroll about, and see the farm grow as stars are earned.
> Each family sets up its own people and pets, and every person has an
> energy bar and stars of their own.

## What is planned for the open-source core

- Todos, reminders (one-off and recurring) and routines
- Calendar events from ICS feeds
- Birthdays
- Weather and a day/night cycle
- Books and reading progress
- Energy, stars and a village that grows with them
- A configurable family: your own people and pets as characters

## Project layout

| Path | What it is |
|---|---|
| `packages/core` | Domain types and rules (energy, stars, reminders, birthdays) and the `DataStore` interface. No I/O. |
| `apps/web` | The dashboard: React, Vite and Tailwind CSS. |
| `apps/server` | The self-hosted server (Hono on Node) with local JSON storage. |

## Getting started

Requires Node 22 or newer.

```sh
npm install
npm run dev:server   # API on http://localhost:8787
npm run dev          # dashboard on http://localhost:5173
```

To open the dashboard from another device on your home network (a tablet on
the wall, a Raspberry Pi with a screen), start it with `npm run dev:lan`
instead of `npm run dev` and browse to `http://<this computer's IP>:5173`.
There is no login yet, so only do this on a network you trust.

Other scripts:

```sh
npm test             # unit tests
npm run typecheck    # TypeScript, all workspaces
npm run build        # production build of the dashboard
```

## The server

The server keeps one family's data as JSON files in `KINVILA_DATA_DIR`
(default `./data`) and is configured with environment variables; see
[`.env.example`](.env.example).

It has **no login yet**. By default it only answers on the computer it runs
on. Set `HOST=0.0.0.0` to reach it from other devices, and only do that on a
network you trust.

The dashboard day runs from 6am to 6am in the family's timezone, so
late-night tasks still count for "today".

| Route | What it does |
|---|---|
| `GET /api/state` | Everything for today: todos, due reminders, routines, upcoming birthdays, books, energy and stars |
| `GET` `PUT /api/members` | The family: people and pets |
| `GET` `PUT /api/settings` | Location, temperature unit and calendars. Calendar addresses are saved but never sent back |
| `GET /api/events?days=10` | Events from the connected calendars for the coming days |
| `GET /api/weather` | Current weather, today's high and low, sunrise and sunset |
| `GET /api/places?q=` | City search, used to pick the location |
| `GET` `POST /api/todos`, `PATCH` `DELETE /api/todos/:id` | Today's todos |
| `GET` `POST /api/reminders`, `POST /api/reminders/:id/complete`, `DELETE /api/reminders/:id` | One-off (`dueOn`) and recurring (`everyDays`) reminders |
| `GET` `POST /api/routines`, `POST /api/routines/:id/punch`, `POST /api/routines/:id/unpunch`, `DELETE /api/routines/:id` | Routines as punch cards: one punch a day gives energy, a full card (5 holes or more) earns a star |
| `GET` `POST /api/birthdays`, `DELETE /api/birthdays/:id` | Birthdays |
| `GET` `POST /api/books`, `POST /api/books/:id/chapter`, `POST /api/books/:id/finish`, `DELETE /api/books/:id` | Books and reading progress |

## The scene

A scene is described entirely as data (see `apps/web/src/scenes/farm.ts` and
the `SceneDef` type in `packages/core`): the ground image, each object with
its position and the ground it stands on, where characters can walk, where
frogs sit, the exits, and how many stars unlock each object.

- **Looking around:** drag to move; pinch, scroll or use the buttons to zoom.
  The last zoom is remembered on each device. Arrow keys and `+`/`-` work too.
- **The family:** the Family panel adds people and pets. A person picks a
  character, a skin tone and a hair color; pets only keep the family company.
  Todos, reminders, routines and books can belong to one person or to
  everyone. Tapping a character, or a face at the top, shows that person's day.
- **Energy and stars:** each person who takes part has an energy bar. What is
  theirs fills their bar, and what belongs to everyone fills every bar. A
  full bar earns that person a star for the day; a full routine card earns
  one for its owner.
- **Growing the farm:** objects appear when every person with stars has
  reached the threshold, so the farm grows at the pace of whoever has the
  fewest, and never loses anything. Someone who joins later starts where the
  farm already is. Thresholds: vegetable garden (3), chicken coop
  (7), orchard (12), greenhouse (20), campfire (30), pier (45), beehives (60).
- **The pond:** every three finished todos or reminders bring a new frog. The
  tenth wears a crown and the twenty-fifth plays the banjo. Carp arrive with
  the pier and poke their heads out of the water now and then.
- **Residents:** hens scratch about in the coop and bees fly around the hives.
  When something appears where a character is standing, they step aside.
- **Exits** to other scenes are shown locked until more scenes exist.

## Languages

The dashboard speaks English and Brazilian Portuguese. It starts in the
browser's language and can be changed in Settings; the choice is remembered on
each device. Every text lives in `apps/web/src/i18n/`: `en.ts` is the
reference, and another language is a file with the same shape, listed in
`index.ts`. The server names each error with a code, and the texts for those codes live in the same files.

## Calendars and weather

Both are set up in the dashboard's Settings panel.

- **Calendars** are read from iCalendar (ICS) feeds, such as Google Calendar's
  "Secret address in iCal format". Repeating events are supported. The address
  works like a password, so it is kept in the data folder and never sent to
  the browser.
- **Weather** comes from [Open-Meteo](https://open-meteo.com/), which needs no
  account. The server sends it only the coordinates of the chosen city.

The scene changes with the weather (clear, partly cloudy, cloudy, fog,
drizzle, rain, snow, thunderstorm) and the time of day (dawn, day, dusk,
night). To see a look without waiting for it, use the preview in Settings or
add it to the address: `http://localhost:5173/?weather=snow&time=night`.
Settings also has a **Demo** that steps the farm through each stage and adds
frogs one by one, without touching the family's real progress
(`?stage=3&frogs=10` does the same from the address).
With "reduce motion" turned on in the system, only still color changes show.

## License

Code is licensed under the [GNU AGPL v3.0 or later](LICENSE).
Copyright (C) 2026 The Ritas Project.

Artwork is **not** covered by the AGPL. See [ASSETS.md](ASSETS.md).
