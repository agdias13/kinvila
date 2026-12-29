# Kinvila

A cozy, gamified family dashboard. Everyday things your family gets done
(todos, routines, reminders, a chapter of a book) fill an energy bar, earn
stars, and grow a little village over time.

You run it on your own computer, and your family's data is kept there.

## What it does

- **A farm that grows with the family.** Look around it, zoom in and out, and
  watch new things appear as stars are earned: a vegetable garden, a chicken
  coop, an orchard and more.
- **Your own family as characters.** Add people and pets, and pick each
  person's character, skin tone and hair color.
- **Energy and stars for each person.** Everyone who takes part has their own
  bar; the farm grows when the whole family gets there.
- **Todos, reminders and routines.** Reminders can be one-off or recurring;
  routines are punch cards.
- **Books, birthdays and calendar events.** Events come from iCalendar feeds.
- **Weather and time of day.** The farm follows the real weather, sunrise and
  sunset where you live.
- **English and Brazilian Portuguese.**

## Project layout

| Path | What it is |
|---|---|
| `packages/core` | Domain types and rules (energy, stars, reminders, birthdays) and the `DataStore` interface. No I/O. |
| `apps/web` | The dashboard: React, Vite and Tailwind CSS. |
| `apps/server` | The self-hosted server (Hono on Node) with local JSON storage. |

## Install and run

You need [Node.js](https://nodejs.org/) 22 or newer.

```sh
git clone https://github.com/agdias13/kinvila.git
cd kinvila
npm install
npm run build
npm start
```

Then open <http://localhost:8787> in a browser on the same computer. The
first time, Kinvila asks you to add your family.

Your data is saved as plain files in `apps/server/data`. Back up that folder
to keep it safe, and copy it to move Kinvila to another computer.

To update later: `git pull`, `npm install`, `npm run build`, and start it
again.

### Settings

Kinvila works without any setup. To change something, copy `.env.example` to
`.env` and edit it:

| Setting | What it does | Default |
|---|---|---|
| `PORT` | The port Kinvila answers on | `8787` |
| `HOST` | Who can reach it: `127.0.0.1` is this computer only | `127.0.0.1` |
| `KINVILA_DATA_DIR` | Where the family's data is kept | `./data` (inside `apps/server`) |
| `KINVILA_TZ` | The family's timezone, such as `America/Sao_Paulo` | the computer's |
| `KINVILA_ALLOWED_HOSTS` | Names other devices open Kinvila at, such as `family-pc,kinvila.local` | none |

### Opening it from other devices

To use Kinvila from a phone, a tablet or another computer at home, set
`HOST=0.0.0.0` in `.env`, start it again, and browse to
`http://<this computer's IP address>:8787` from the other device. To use the
computer's name instead, such as `http://family-pc:8787`, also add that name to
`KINVILA_ALLOWED_HOSTS`. Kinvila refuses names it does not know, so that a web
page cannot reach it by pointing its own name at your computer.

Kinvila has **no login yet**: anyone who can reach that address can see and
change everything. Only do this on a home network you trust, and do not open
it to the internet.

### Keeping it running

`npm start` runs until you close it. To have Kinvila start with the computer,
use your system's own way of running a command at startup: Task Scheduler on
Windows, a launch agent on macOS, or a systemd service on Linux. The command
to run is `npm start`, from the `kinvila` folder.

## Working on Kinvila

```sh
npm run dev:server   # API on http://localhost:8787, restarts on changes
npm run dev          # dashboard on http://localhost:5173, with live reload
npm run dev:lan      # the same, reachable from other devices on your network
npm test             # unit tests
npm run typecheck    # TypeScript, all workspaces
```

## The server

The server keeps one family's data as JSON files and serves both the API and
the built dashboard. The dashboard day runs from 6am to 6am in the family's timezone, so
late-night tasks still count for "today".

| Route | What it does |
|---|---|
| `GET /api/state` | Everything for today: todos, due reminders, routines, upcoming birthdays, books, energy and stars |
| `GET` `PUT /api/members` | The family: people and pets |
| `GET` `PUT /api/settings` | Location, temperature unit and calendars. Calendar addresses are saved but never sent back |
| `GET /api/events?days=10` | Events from the connected calendars for the coming days |
| `GET /api/weather` | Current weather, today's high and low, sunrise and sunset |
| `GET /api/places?q=` | City search, used to pick the location |
| `GET` `POST /api/todos`, `PATCH` `DELETE /api/todos/:id` | The todos still to do, and the ones finished today. A todo stays until it is done or deleted |
| `GET` `POST /api/reminders`, `POST /api/reminders/:id/complete`, `DELETE /api/reminders/:id` | One-off (`dueOn`) and recurring reminders: every few days counted from the day it was done (`everyDays`), or on fixed days of the week (`weekdays`, 0 for Sunday to 6 for Saturday) |
| `GET` `POST /api/routines`, `POST /api/routines/:id/punch`, `POST /api/routines/:id/unpunch`, `DELETE /api/routines/:id` | Routines as punch cards: one punch a day gives energy, a full card (5 holes or more) fills the day's energy bar |
| `GET` `POST /api/birthdays`, `DELETE /api/birthdays/:id` | Birthdays |
| `GET /api/birthdays/from-calendars`, `POST /api/birthdays/import` | Birthdays found in the connected calendars, and adding the chosen ones |
| `GET` `POST /api/books`, `POST /api/books/:id/chapter`, `POST /api/books/:id/finish`, `DELETE /api/books/:id` | Books and reading progress |
| `POST /api/farm/finish` | What a family that unlocked the whole farm does next: `keep` (stay, stars keep counting) or `restart` (stars and frogs back to zero) |

## The scene

A scene is described entirely as data (see `apps/web/src/scenes/farm.ts` and
the `SceneDef` type in `packages/core`): the ground image, each object with
its position and the ground it stands on, where characters can walk, where
frogs sit, the exits, and how many stars unlock each object.

- **Looking around:** drag to move; pinch, scroll or use the buttons to zoom.
  The last zoom is remembered on each device. Arrow keys and `+`/`-` work too.
- **The family:** the Family panel adds people and pets. A person picks a
  character, a skin tone and a hair color; pets only keep the family company.
  Todos and reminders can belong to one person or to everyone; routines and
  books always belong to one person, so they are kept on that person's card.
  Tapping a character, or a face at the top, opens it: their todos, reminders, routines and books.
- **Energy and stars:** each person who takes part has an energy bar. What is
  theirs fills their bar, and what belongs to everyone fills every bar. A
  full bar earns that person a star for the day, and that is the most
  anyone earns in a day. A full routine card fills its owner's bar for the day.
- **Growing the farm:** objects appear when every person with stars has
  reached the threshold, so the farm grows at the pace of whoever has the
  fewest, and never loses anything. Someone who joins later starts where the
  farm already is. Thresholds: vegetable garden (2), chicken coop
  (4), orchard (6). The farm here ends at the orchard; the hosted Kinvila at
  kinvila.theritasproject.com carries on with more of it.
- **The pond:** every three finished todos or reminders bring a new frog. The
  tenth wears a crown and the twenty-fifth plays the banjo.
- **Residents:** hens scratch about in the coop.
  When something appears where a character is standing, they step aside.
- **Exits** to other scenes are shown locked: more scenes come with a
  subscription to the hosted Kinvila.

## Languages

The dashboard speaks English and Brazilian Portuguese. It starts in the
browser's language and can be changed in Settings; the choice is remembered on
each device. Every text lives in `apps/web/src/i18n/`: `en.ts` is the
reference, and another language is a file with the same shape, listed in
`index.ts`. The server names each error with a code, and the texts for those
codes live in the same files.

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
add it to the address: `http://localhost:8787/?weather=snow&time=night`.
Settings also has a **Demo** that steps the farm through each stage and adds
frogs one by one, without touching the family's real progress
(`?stage=3&frogs=10` does the same from the address).
With "reduce motion" turned on in the system, only still color changes show.

## License

Code is licensed under the [GNU AGPL v3.0 or later](LICENSE).
Copyright (C) 2026 The Ritas Project.

Artwork is **not** covered by the AGPL. See [ASSETS.md](ASSETS.md).
