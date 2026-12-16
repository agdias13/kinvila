import type { DayState, SceneObject, Weather } from "@kinvila/core";
import { StarIcon, WeatherIcon } from "./icons.tsx";
import { Face } from "./People.tsx";
import { outlined } from "./ui.tsx";

function formatDay(day: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** What still stands between the family and the next object on the farm. */
function goalText(state: DayState, next: SceneObject | undefined): string | null {
  if (next?.unlockStars === undefined) return null;
  const goal = next.unlockStars;
  const name = next.name.toLowerCase();
  if (state.people.length === 0) return `${goal - state.farmStars} more for the ${name}`;
  const behind = state.people
    .filter((p) => p.stars < goal)
    .map((p) => ({ name: state.members.find((m) => m.id === p.memberId)?.name ?? "Someone", missing: goal - p.stars }));
  if (behind.length === 0) return null;
  const stars = (n: number) => `${n} more ${n === 1 ? "star" : "stars"}`;
  if (behind.length === 1) return `${stars(behind[0]!.missing)} from ${behind[0]!.name} for the ${name}`;
  return `For the ${name}: ${behind.map((b) => `${b.name} ${b.missing} more`).join(", ")}`;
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
  const stars = state.farmStars;
  const goal = goalText(state, next);
  const starsHint = `${stars} ${stars === 1 ? "star" : "stars"} on the farm${goal ? `. ${goal}` : ""}`;
  const percent = Math.round((state.energy / state.energyMax) * 100);
  const everyone = state.people.length > 0;
  return (
    <div className="absolute top-3 left-3 flex max-w-[calc(100vw-5.5rem)] flex-col items-start gap-2 md:top-5 md:left-5 md:flex-row">
      <div className={`flex items-center gap-3 rounded-full bg-cream px-4 py-2 ${outlined}`}>
        <span className="text-sm font-extrabold whitespace-nowrap">{formatDay(state.day)}</span>
        {everyone ? null : (
          <div
            role="progressbar"
            aria-label="Energy"
            aria-valuemin={0}
            aria-valuemax={state.energyMax}
            aria-valuenow={state.energy}
            title={`Energy ${state.energy} of ${state.energyMax}`}
            className="h-3 w-14 overflow-hidden rounded-full border-2 border-ink bg-sand-deep md:w-32"
          >
            <div className="h-full bg-leaf transition-[width] duration-500" style={{ width: `${percent}%` }} />
          </div>
        )}
        {weather ? (
          <span
            className="flex items-center gap-1 text-sm font-extrabold whitespace-nowrap"
            title={`${weather.condition.replace("-", " ")}${
              weather.high !== undefined && weather.low !== undefined
                ? `, high ${Math.round(weather.high)}°, low ${Math.round(weather.low)}°`
                : ""
            }`}
          >
            <WeatherIcon condition={weather.condition} night={night} />
            <span aria-label={`${Math.round(weather.temperature)} degrees, ${weather.condition.replace("-", " ")}`}>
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
          <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
            {state.people.map((person) => {
              const member = state.members.find((m) => m.id === person.memberId);
              if (!member) return null;
              const label = `${member.name}: energy ${person.energy} of ${state.energyMax}, ${person.stars} ${person.stars === 1 ? "star" : "stars"}`;
              return (
                <li key={member.id}>
                  <button type="button" aria-label={label} title={label} onClick={() => onPickPerson(member.id)} className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full pr-1 hover:bg-sand">
                    <Face member={member} size={34} />
                    <span className="flex flex-col gap-0.5">
                      <span className="h-2.5 w-12 overflow-hidden rounded-full border-2 border-ink bg-sand-deep">
                        <span className="block h-full bg-leaf transition-[width] duration-500" style={{ width: `${(person.energy / state.energyMax) * 100}%` }} />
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
          {goal ? <p className="m-0 px-1 text-xs font-extrabold text-ink-soft">{goal}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
