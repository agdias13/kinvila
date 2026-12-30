import { useState } from "react";
import type { DayEvent, EventsResponse } from "@kinvila/core";
import { CalendarIcon } from "./icons.tsx";
import { Empty, outlined } from "./ui.tsx";
import { useT, type Strings } from "../i18n/index.ts";

/** How many of today's events the card shows before the rest are folded away. */
const CARD_LIMIT = 2;
export const UPCOMING_DAYS = 10;

function timeLabel(event: DayEvent, t: Strings): string {
  if (event.allDay || !event.start) return t.events.allDay;
  return new Intl.DateTimeFormat(t.locale, { hour: "numeric", minute: "2-digit" }).format(new Date(event.start));
}

function dayLabel(day: string, t: Strings): string {
  return new Intl.DateTimeFormat(t.locale, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

function EventRow({ event }: { event: DayEvent }) {
  const t = useT();
  return (
    <li className="flex items-baseline gap-2.5 rounded-[12px] border-2 border-ink bg-sand px-2.5 py-2">
      <span className="w-[4.6rem] shrink-0 text-[13px] font-extrabold whitespace-nowrap text-ink-soft">{timeLabel(event, t)}</span>
      <span className="min-w-0 font-bold break-words">{event.title}</span>
    </li>
  );
}

function EventList({ events }: { events: DayEvent[] }) {
  return <ul className="m-0 flex list-none flex-col gap-2 p-0">{events.map((e) => <EventRow key={e.id} event={e} />)}</ul>;
}

/** Events grouped under a heading for each day. */
function ByDay({ data }: { data: EventsResponse }) {
  const t = useT();
  const days = [...new Set(data.events.map((e) => e.day))];
  if (days.length === 0) return <Empty>{t.events.nothingNext(UPCOMING_DAYS)}</Empty>;
  return (
    <>
      {days.map((day) => (
        <section key={day} className="flex flex-col gap-2">
          <h3 className="m-0 text-sm font-extrabold tracking-wide text-ink-soft uppercase">
            {day === data.today ? t.events.today : dayLabel(day, t)}
          </h3>
          <EventList events={data.events.filter((e) => e.day === day)} />
        </section>
      ))}
    </>
  );
}

function Failed({ names }: { names: string[] }) {
  const t = useT();
  if (names.length === 0) return null;
  return (
    <p role="status" className="m-0 text-sm font-bold text-berry">
      {t.events.failed(names)}
    </p>
  );
}

/** The full list, used in the panel that phones open from the dock. */
export function EventsPanel({ data, hasCalendars }: { data: EventsResponse | null; hasCalendars: boolean }) {
  const t = useT();
  if (!hasCalendars) return <Empty>{t.events.noCalendar}</Empty>;
  if (!data) return <Empty>{t.events.loading}</Empty>;
  return (
    <>
      <Failed names={data.failed} />
      <ByDay data={data} />
    </>
  );
}

const CORNER = {
  "bottom-right": "right-[calc(1.25rem+var(--safe-r))] bottom-[calc(1.25rem+var(--safe-b))]",
  "bottom-left": "bottom-[calc(1.25rem+var(--safe-b))] left-[calc(1.25rem+var(--safe-l))]",
  "top-right": "top-[calc(1.25rem+var(--safe-t))] right-[calc(1.25rem+var(--safe-r))]",
} as const;

/** Today's events, always visible on wide screens, with the coming days one tap away. */
export function EventsCard({
  data,
  corner,
}: {
  data: EventsResponse;
  corner: keyof typeof CORNER;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const [upcoming, setUpcoming] = useState(false);
  const today = data.events.filter((e) => e.day === data.today);
  const shown = expanded ? today : today.slice(0, CARD_LIMIT);
  const hidden = today.length - CARD_LIMIT;

  return (
    <aside
      aria-label={t.panels.events}
      className={`absolute hidden max-h-[70vh] w-[290px] flex-col gap-2 rounded-[20px] bg-cream p-3.5 md:flex ${CORNER[corner]} ${outlined}`}
    >
      <header className="flex items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-sm font-extrabold">
          <CalendarIcon size={16} />
          {upcoming ? t.events.nextDays(UPCOMING_DAYS) : t.events.today}
        </h2>
        <button
          type="button"
          onClick={() => setUpcoming(!upcoming)}
          className="-my-2 flex min-h-11 cursor-pointer items-center rounded-full px-2 text-[13px] font-extrabold text-ink-soft underline decoration-2 underline-offset-2 hover:text-ink"
        >
          {upcoming ? t.events.today : t.events.nextDays(UPCOMING_DAYS)}
        </button>
      </header>
      <Failed names={data.failed} />
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
        {upcoming ? (
          <ByDay data={data} />
        ) : today.length === 0 ? (
          <p className="m-0 py-1 text-sm font-bold text-ink-soft">{t.events.noneToday}</p>
        ) : (
          <>
            <EventList events={shown} />
            {hidden > 0 ? (
              <button
                type="button"
                onClick={() => setExpanded(!expanded)}
                className="min-h-11 cursor-pointer rounded-[12px] border-2 border-dashed border-ink bg-transparent text-sm font-extrabold hover:bg-sand"
              >
                {expanded ? t.events.showLess : t.events.more(hidden)}
              </button>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
