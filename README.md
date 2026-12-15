# Kinvila

A cozy, gamified family dashboard. Everyday things your family gets done
(todos, routines, reminders, a chapter of a book) fill an energy bar, earn
stars, and grow a little village over time.

> **Status: early scaffold.** The project structure, the shared domain logic
> and the tooling are in place. The dashboard itself is being built.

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
| `packages/core` | Domain types and rules (energy, birthdays) and the `DataStore` interface. No I/O. |
| `apps/web` | The dashboard: React, Vite and Tailwind CSS. |
| `apps/server` | The self-hosted server (Hono on Node). |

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

## License

Code is licensed under the [GNU AGPL v3.0 or later](LICENSE).
Copyright (C) 2026 The Rita's Project.

Artwork is **not** covered by the AGPL. See [ASSETS.md](ASSETS.md).
