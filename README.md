# Kinvila

A cozy, gamified family dashboard. Everyday things your family gets done
(todos, routines, reminders, a chapter of a book) fill an energy bar, earn
stars, and grow a little village over time.

> **Status: early development.** The self-hosted server works, and the
> dashboard shows a farm scene with working panels for todos, reminders,
> routines, books and birthdays. Calendar events, weather, the walkable scene
> and the family setup page are still to come.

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
| `GET` `POST /api/todos`, `PATCH` `DELETE /api/todos/:id` | Today's todos |
| `GET` `POST /api/reminders`, `POST /api/reminders/:id/complete`, `DELETE /api/reminders/:id` | One-off (`dueOn`) and recurring (`everyDays`) reminders |
| `GET` `POST /api/routines`, `POST /api/routines/:id/punch`, `POST /api/routines/:id/unpunch`, `DELETE /api/routines/:id` | Routines as punch cards: one punch a day gives energy, a full card (5 holes or more) earns a star |
| `GET` `POST /api/birthdays`, `DELETE /api/birthdays/:id` | Birthdays |
| `GET` `POST /api/books`, `POST /api/books/:id/chapter`, `POST /api/books/:id/finish`, `DELETE /api/books/:id` | Books and reading progress |

## License

Code is licensed under the [GNU AGPL v3.0 or later](LICENSE).
Copyright (C) 2026 The Ritas Project.

Artwork is **not** covered by the AGPL. See [ASSETS.md](ASSETS.md).
