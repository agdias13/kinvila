import type { DayState, SceneObject, Weather } from "@kinvila/core";
import { StarIcon, WeatherIcon } from "./icons.tsx";
import { Face } from "./People.tsx";
import { EnergyMark, outlined } from "./ui.tsx";
import { useT, type Strings } from "../i18n/index.ts";

function formatDay(day: string, t: Strings): string {
  return new Intl.DateTimeFormat(t.locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** What still stands between the family and the next object on the farm. */
function goalText(state: DayState, next: SceneObject | undefined, t: Strings): string | null {
  if (next?.unlockStars === undefined) return null;
  const goal = next.unlockStars;
  if (state.farmLimit !== undefined && goal > state.farmLimit) return t.status.farmLimit;
  const name = t.scene.objects[next.id] ?? next.name;
  if (state.people.length === 0) return t.status.goal(name, [{ missing: goal - state.farmStars }]);
  const behind = state.people
    .filter((p) => p.stars < goal)
    .map((p) => ({ name: state.members.find((m) => m.id === p.memberId)?.name ?? t.status.someone, missing: goal - p.stars }));
  if (behind.length === 0) return null;
  return t.status.goal(name, behind);
}

export function StatusPill({
  state,
  weather,
  night,
  next,
  onPickPerson,
}: {
  state: DayState;
  weather: Weather | null;
  night: boolean;
  /** The next object the family is working toward, if any. */
  next?: SceneObject | undefined;
  onPickPerson: (memberId: string) => void;
}) {
  const t = useT();
  const stars = state.farmStars;
  const goal = goalText(state, next, t);
  const starsHint = `${t.status.farmStars(stars)}${goal ? `. ${goal}` : ""}`;
  const condition = weather ? t.weather[weather.condition] : "";
  const percent = Math.round((state.energy / state.energyMax) * 100);
  const everyone = state.people.length > 0;
  return (
    <div className="absolute top-[calc(0.75rem+var(--safe-t))] left-[calc(0.75rem+var(--safe-l))] flex max-w-[calc(100vw-5.5rem-var(--safe-l)-var(--safe-r))] flex-col items-start gap-2 md:top-[calc(1.25rem+var(--safe-t))] md:left-[calc(1.25rem+var(--safe-l))] md:flex-row">
      <div className={`flex items-center gap-3 rounded-full bg-cream px-4 py-2 ${outlined}`}>
        <span className="text-sm font-extrabold whitespace-nowrap">{formatDay(state.day, t)}</span>
        {everyone ? null : (
          <span className="flex items-center gap-1" data-tour="energy">
          <EnergyMark size={16} />
          <div
            role="progressbar"
            aria-label={t.status.energy}
            aria-valuemin={0}
            aria-valuemax={state.energyMax}
            aria-valuenow={state.energy}
            title={t.status.energyOf(state.energy, state.energyMax)}
            className="h-3 w-14 overflow-hidden rounded-full border-2 border-ink bg-sand-deep md:w-32"
          >
            <div className="h-full bg-leaf transition-[width] duration-500" style={{ width: `${percent}%` }} />
          </div>
          </span>
        )}
        {weather ? (
          <span
            className="flex items-center gap-1 text-sm font-extrabold whitespace-nowrap"
            title={`${condition}${
              weather.high !== undefined && weather.low !== undefined ? `, ${t.status.highLow(Math.round(weather.high), Math.round(weather.low))}` : ""
            }`}
          >
            <WeatherIcon condition={weather.condition} night={night} />
            <span aria-label={t.status.degrees(Math.round(weather.temperature), condition)}>
              {Math.round(weather.temperature)}°
            </span>
          </span>
        ) : null}
        <span className="flex items-center gap-1 text-sm font-extrabold" title={starsHint}>
          <span className="text-gold [&_svg]:stroke-ink">
            <StarIcon />
          </span>
          <span aria-label={starsHint}>{stars}</span>
        </span>
      </div>

      {everyone ? (
        <div className={`flex max-w-full flex-col gap-1 rounded-[18px] bg-cream px-2 py-1.5 ${outlined}`}>
          <ul data-tour="energy" className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
            {state.people.map((person, index) => {
              const member = state.members.find((m) => m.id === person.memberId);
              if (!member) return null;
              const label = t.status.person(member.name, person.energy, state.energyMax, person.stars);
              return (
                // Each person takes an equal share of the card, so a small family's bars reach its edge.
                <li key={member.id} className="min-w-[5.75rem] flex-1">
                  <button type="button" aria-label={label} title={label} data-tour={index === 0 ? "face" : undefined} onClick={() => onPickPerson(member.id)} className="flex min-h-11 w-full cursor-pointer items-center gap-1.5 rounded-full pr-1 hover:bg-sand">
                    <Face member={member} size={34} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center gap-0.5">
                        <EnergyMark size={12} />
                        <span className="h-2.5 min-w-10 flex-1 overflow-hidden rounded-full border-2 border-ink bg-sand-deep">
                          <span className="block h-full bg-leaf transition-[width] duration-500" style={{ width: `${(person.energy / state.energyMax) * 100}%` }} />
                        </span>
                      </span>
                      <span className="flex items-center gap-0.5 text-xs leading-none font-extrabold">
                        <span className="text-gold [&_svg]:stroke-ink">
                          <StarIcon size={12} />
                        </span>
                        {person.stars}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {goal ? (
            <p data-goal className="m-0 px-1 text-xs font-extrabold text-ink-soft">
              {/* "+2" alone does not say two of what: each count is followed by the star. */}
              {goal.split(/(\+\d+)/).map((part, i) =>
                i % 2 === 1 ? (
                  <span key={i} className="inline-flex items-center gap-0.5 align-bottom whitespace-nowrap">
                    {part}
                    <span className="inline-flex text-gold [&_svg]:stroke-ink">
                      <StarIcon size={12} />
                    </span>
                    <span className="sr-only"> {t.status.starsWord}</span>
                  </span>
                ) : (
                  part
                ),
              )}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
