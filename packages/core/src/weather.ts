export type WeatherCondition =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "thunderstorm";

export const WEATHER_CONDITIONS: WeatherCondition[] = [
  "clear",
  "partly-cloudy",
  "cloudy",
  "fog",
  "drizzle",
  "rain",
  "snow",
  "thunderstorm",
];

export type TemperatureUnit = "celsius" | "fahrenheit";

export interface Weather {
  temperature: number;
  high?: number;
  low?: number;
  unit: TemperatureUnit;
  condition: WeatherCondition;
  /** Today's sunrise and sunset as ISO 8601 instants (UTC). */
  sunrise?: string;
  sunset?: string;
}

/** Groups a WMO weather interpretation code into the conditions the scene can show. */
export function conditionFromWmo(code: number): WeatherCondition {
  if (code === 0) return "clear";
  if (code === 1 || code === 2) return "partly-cloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95 && code <= 99) return "thunderstorm";
  return "cloudy";
}

export type DayPhase = "dawn" | "day" | "dusk" | "night";
export const DAY_PHASES: DayPhase[] = ["dawn", "day", "dusk", "night"];

const MINUTE = 60_000;

/**
 * The part of the day for a moment in time. Dawn and dusk are the stretches
 * around sunrise and sunset. Without sun times, falls back to a 6:30 sunrise
 * and 18:30 sunset counted from `fallbackHour` (the local hour, 0 to 24).
 */
export function dayPhase(
  now: number,
  sun: { sunrise?: string | undefined; sunset?: string | undefined },
  fallbackHour: number,
): DayPhase {
  const sunrise = sun.sunrise ? Date.parse(sun.sunrise) : NaN;
  const sunset = sun.sunset ? Date.parse(sun.sunset) : NaN;
  if (Number.isNaN(sunrise) || Number.isNaN(sunset)) {
    if (fallbackHour >= 6 && fallbackHour < 7.25) return "dawn";
    if (fallbackHour >= 7.25 && fallbackHour < 17.75) return "day";
    if (fallbackHour >= 17.75 && fallbackHour < 19) return "dusk";
    return "night";
  }
  if (now >= sunrise - 30 * MINUTE && now < sunrise + 45 * MINUTE) return "dawn";
  if (now >= sunrise + 45 * MINUTE && now < sunset - 45 * MINUTE) return "day";
  if (now >= sunset - 45 * MINUTE && now < sunset + 30 * MINUTE) return "dusk";
  return "night";
}
