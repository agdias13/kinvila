import { useState } from "react";
import type { DayEvent, EventsResponse } from "@kinvila/core";
import { CalendarIcon } from "./icons.tsx";
import { Empty, outlined } from "./ui.tsx";

/** How many of today's events the card shows before the rest are folded away. */
const CARD_LIMIT = 2;
export const UPCOMING_DAYS = 10;

const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function timeLabel(event: DayEvent): string {
  return event.allDay || !event.start ? "All day" : timeFormat.format(new Date(event.start));
}

function EventRow({ event }: { event: DayEvent }) {
  return (
    <li className="flex items-baseline gap-2.5 rounded-[12px] border-2 border-ink bg-sand px-2.5 py-2">
      <span className="w-[4.6rem] shrink-0 text-[13px] font-extrabold whitespace-nowrap text-ink-soft">{timeLabel(event)}</span>
      <span className="min-w-0 font-bold break-words">{event.title}</span>
    </li>
  );
}

function EventList({ events }: { events: DayEvent[] }) {
  return <ul className="m-0 flex list-none flex-col gap-2 p-0">{events.map((e) => <EventRow key={e.id} event={e} />)}</ul>;
}

/** Events grouped under a heading for each day. */
function ByDay({ data }: { data: EventsResponse }) {
  const days = [...new Set(data.events.map((e) => e.day))];
  if (days.length === 0) return <Empty>Nothing in the next {UPCOMING_DAYS} days.</Empty>;
  return (
    <>
      {days.map((day) => (
        <section key={day} className="flex flex-col gap-2">
          <h3 className="m-0 text-sm font-extrabold tracking-wide text-ink-soft uppercase">
            {day === data.today ? "Today" : dayFormat.format(new Date(`${day}T00:00:00Z`))}
          </h3>
          <EventList events={data.events.filter((e) => e.day === day)} />
        </section>
      ))}
    </>
  );
}

function Failed({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return (
    <p role="status" className="m-0 text-sm font-bold text-berry">
      Couldn't load: {names.join(", ")}
    </p>
  );
}

/** The full list, used in the panel that phones open from the dock. */
export function EventsPanel({ data, hasCalendars }: { data: EventsResponse | null; hasCalendars: boolean }) {
  if (!hasCalendars) return <Empty>No calendar connected yet. Add one in Settings.</Empty>;
  if (!data) return <Empty>Loading events…</Empty>;
  return (
    <>
      <Failed names={data.failed} />
      <ByDay data={data} />
    </>
  );
}

const CORNER = {
  "bottom-right": "right-5 bottom-5",
  "bottom-left": "bottom-5 left-5",
  "top-right": "top-5 right-5",
} as const;

/** Today's events, always visible on wide screens, with the coming days one tap away. */
export function EventsCard({
  data,
  corner,
}: {
  data: EventsResponse;
  corner: keyof typeof CORNER;
}) {
  const [expanded, setExpanded] = useState(false);
  const [upcoming, setUpcoming] = useState(false);
  const today = data.events.filter((e) => e.day === data.today);
  const shown = expanded ? today : today.slice(0, CARD_LIMIT);
  const hidden = today.length - CARD_LIMIT;

  return (
    <aside
      aria-label="Events"
      className={`absolute hidden max-h-[70vh] w-[290px] flex-col gap-2 rounded-[20px] bg-cream p-3.5 md:flex ${CORNER[corner]} ${outlined}`}
    >
      <header className="flex items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-sm font-extrabold">
          <CalendarIcon size={16} />
          {upcoming ? `Next ${UPCOMING_DAYS} days` : "Today"}
        </h2>
        <button
          type="button"
          onClick={() => setUpcoming(!upcoming)}
          className="-my-2 flex min-h-11 cursor-pointer items-center rounded-full px-2 text-[13px] font-extrabold text-ink-soft underline decoration-2 underline-offset-2 hover:text-ink"
        >
          {upcoming ? "Today" : `Next ${UPCOMING_DAYS} days`}
        </button>
      </header>
      <Failed names={data.failed} />
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
        {upcoming ? (
          <ByDay data={data} />
        ) : today.length === 0 ? (
          <p className="m-0 py-1 text-sm font-bold text-ink-soft">No events today.</p>
        ) : (
          <>
            <EventList events={shown} />
            {hidden > 0 ? (
              <button
                type="button"
                onClick={() => setExpanded(!expanded)}
                className="min-h-11 cursor-pointer rounded-[12px] border-2 border-dashed border-ink bg-transparent text-sm font-extrabold hover:bg-sand"
              >
                {expanded ? "Show less" : `+${hidden} more`}
              </button>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
