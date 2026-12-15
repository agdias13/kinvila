import type { DayState, Weather } from "@kinvila/core";
import { StarIcon, WeatherIcon } from "./icons.tsx";
import { outlined } from "./ui.tsx";

function formatDay(day: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

export function StatusPill({ state, weather, night }: { state: DayState; weather: Weather | null; night: boolean }) {
  const percent = Math.round((state.energy / state.energyMax) * 100);
  return (
    <div className={`absolute top-3 left-3 flex items-center gap-3 rounded-full bg-cream px-4 py-2 md:top-5 md:left-5 ${outlined}`}>
      <span className="text-sm font-extrabold whitespace-nowrap">{formatDay(state.day)}</span>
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
      <span className="flex items-center gap-1 text-sm font-extrabold" title={`${state.progress.stars} stars`}>
        <span className="text-gold [&_svg]:stroke-ink">
          <StarIcon />
        </span>
        <span aria-label={`${state.progress.stars} stars`}>{state.progress.stars}</span>
      </span>
    </div>
  );
}
