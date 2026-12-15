import { useCallback, useState, type CSSProperties, type ReactNode } from "react";
import { dayPhase, DAY_PHASES, WEATHER_CONDITIONS, type DayPhase, type WeatherCondition } from "@kinvila/core";
import { api } from "./api.ts";
import { Atmosphere } from "./components/Atmosphere.tsx";
import { BirthdaysPanel } from "./components/BirthdaysPanel.tsx";
import { BooksPanel } from "./components/BooksPanel.tsx";
import { EventsCard, EventsPanel, UPCOMING_DAYS } from "./components/Events.tsx";
import { BellIcon, BookIcon, CalendarIcon, CloseIcon, SettingsIcon, RepeatIcon, TodoIcon } from "./components/icons.tsx";
import { MailboxBalloon } from "./components/MailboxBalloon.tsx";
import { Panel } from "./components/Panel.tsx";
import { RemindersPanel } from "./components/RemindersPanel.tsx";
import { RoutinesPanel } from "./components/RoutinesPanel.tsx";
import { SettingsPanel, type Preview } from "./components/SettingsPanel.tsx";
import { StatusPill } from "./components/StatusPill.tsx";
import { TodosPanel } from "./components/TodosPanel.tsx";
import { outlined, RoundButton } from "./components/ui.tsx";
import { farm } from "./scenes/farm.ts";
import { useDashboard } from "./useDashboard.ts";
import { useLive, useNow } from "./useLive.ts";

type PanelId = "todos" | "reminders" | "routines" | "books" | "birthdays" | "events" | "settings";

/** `phoneOnly` buttons stand in for something wide screens show right on the scene. */
const DOCK: { id: PanelId; label: string; icon: ReactNode; phoneOnly?: boolean }[] = [
  { id: "events", label: "Events", icon: <CalendarIcon />, phoneOnly: true },
  { id: "todos", label: "Todos", icon: <TodoIcon /> },
  { id: "reminders", label: "Reminders", icon: <BellIcon /> },
  { id: "routines", label: "Routines", icon: <RepeatIcon /> },
  { id: "books", label: "Books", icon: <BookIcon /> },
  { id: "settings", label: "Settings", icon: <SettingsIcon /> },
];

const TITLES: Record<PanelId, string> = {
  todos: "Todos",
  reminders: "Reminders",
  routines: "Routines",
  books: "Books",
  birthdays: "Birthdays",
  events: "Events",
  settings: "Settings",
};

const loadEvents = () => api.events(UPCOMING_DAYS);
const loadWeather = () => api.weather();
const loadSettings = () => api.settings();

/** `?weather=snow&time=night` in the address shows that scene, handy for trying the looks. */
function previewFromAddress(): Preview {
  const params = new URLSearchParams(window.location.search);
  const weather = params.get("weather") as WeatherCondition;
  const time = params.get("time") as DayPhase;
  return {
    condition: WEATHER_CONDITIONS.includes(weather) ? weather : "live",
    phase: DAY_PHASES.includes(time) ? time : "live",
  };
}

export function App() {
  const { state, error, run, dismissError } = useDashboard();
  const [open, setOpen] = useState<PanelId | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const scene = farm;

  const events = useLive(loadEvents, 5 * 60_000);
  const weather = useLive(loadWeather, 15 * 60_000);
  const settings = useLive(loadSettings, 30 * 60_000);
  const [preview, setPreview] = useState(previewFromAddress);
  const now = useNow();

  const live = weather.value?.weather ?? null;
  const local = new Date(now);
  const livePhase = dayPhase(now, live ?? {}, local.getHours() + local.getMinutes() / 60);
  const phase = preview.phase === "live" ? livePhase : preview.phase;
  const condition = preview.condition === "live" ? (live?.condition ?? "clear") : preview.condition;
  const hasCalendars = (settings.value?.calendars.length ?? 0) > 0;
  const refreshLive = () => {
    events.refresh();
    weather.refresh();
    settings.refresh();
  };

  return (
    <main className="relative h-full w-full overflow-hidden">
      <h1 className="sr-only">Kinvila</h1>

      {/* The scene covers the screen and keeps its proportions; children are placed in fractions of it. */}
      <div
        className="absolute top-1/2 -translate-y-1/2"
        style={
          {
            "--scene-w": `max(100vw, calc(100vh * ${scene.width / scene.height}))`,
            width: "var(--scene-w)",
            aspectRatio: `${scene.width} / ${scene.height}`,
            // On narrow screens the scene is wider than the screen: keep the focus point in view.
            left: `clamp(calc(100vw - var(--scene-w)), calc(50vw - var(--scene-w) * ${scene.focusX}), 0px)`,
          } as CSSProperties
        }
      >
        <img src={scene.image} alt="" className="absolute inset-0 size-full select-none" draggable={false} />
        <Atmosphere condition={condition} phase={phase} />
        {state ? (
          <MailboxBalloon
            birthdays={state.birthdays}
            x={scene.mailbox.x}
            y={scene.mailbox.y}
            onOpen={() => setOpen(open === "birthdays" ? null : "birthdays")}
          />
        ) : null}
      </div>

      {state ? <StatusPill state={state} weather={live} night={livePhase === "night"} /> : null}
      {hasCalendars && events.value ? <EventsCard data={events.value} corner={scene.eventsCorner} /> : null}

      <nav
        aria-label="Panels"
        className="absolute right-0 bottom-5 left-0 flex justify-center gap-3 md:top-1/2 md:right-auto md:bottom-auto md:left-5 md:-translate-y-1/2 md:flex-col"
      >
        {DOCK.map((item) => (
          <span key={item.id} className={item.phoneOnly ? "md:hidden" : undefined}>
            <RoundButton
              label={item.label}
              active={open === item.id}
              onClick={() => setOpen(open === item.id ? null : item.id)}
            >
              {item.icon}
            </RoundButton>
          </span>
        ))}
      </nav>

      {state && open ? (
        <Panel title={TITLES[open]} onClose={close}>
          {open === "todos" ? <TodosPanel state={state} run={run} /> : null}
          {open === "reminders" ? <RemindersPanel state={state} run={run} /> : null}
          {open === "routines" ? <RoutinesPanel state={state} run={run} /> : null}
          {open === "books" ? <BooksPanel state={state} run={run} /> : null}
          {open === "birthdays" ? <BirthdaysPanel state={state} run={run} /> : null}
          {open === "events" ? <EventsPanel data={events.value} hasCalendars={hasCalendars} /> : null}
          {open === "settings" ? (
            <SettingsPanel run={run} preview={preview} onPreview={setPreview} onSaved={refreshLive} />
          ) : null}
        </Panel>
      ) : null}

      {error ? (
        <div
          role="alert"
          className={`absolute top-16 left-1/2 flex w-[min(92vw,420px)] -translate-x-1/2 items-center gap-3 rounded-[18px] bg-cream py-2 pr-2 pl-4 font-bold md:top-5 ${outlined}`}
        >
          <span className="flex-1">{error}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={dismissError}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-sand"
          >
            <CloseIcon size={18} />
          </button>
        </div>
      ) : null}
    </main>
  );
}
