import { conditionFromWmo, type Location, type TemperatureUnit, type Weather } from "@kinvila/core";

type Fetch = typeof fetch;

/** How long a forecast is reused before asking again. */
const CACHE_MS = 15 * 60_000;

interface ForecastJson {
  utc_offset_seconds?: number;
  current?: { temperature_2m?: number; weather_code?: number };
  daily?: {
    sunrise?: string[];
    sunset?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
}

/** Open-Meteo gives local wall-clock times; this turns one into a UTC instant. */
function toInstant(local: string | undefined, offsetSeconds: number): string | undefined {
  if (!local) return undefined;
  const ms = Date.parse(`${local}:00Z`);
  return Number.isNaN(ms) ? undefined : new Date(ms - offsetSeconds * 1000).toISOString();
}

export function weatherFromForecast(json: ForecastJson, unit: TemperatureUnit): Weather {
  const temperature = json.current?.temperature_2m;
  const code = json.current?.weather_code;
  if (typeof temperature !== "number" || typeof code !== "number") {
    throw new Error("The forecast is missing the current weather");
  }
  const offset = json.utc_offset_seconds ?? 0;
  const high = json.daily?.temperature_2m_max?.[0];
  const low = json.daily?.temperature_2m_min?.[0];
  const sunrise = toInstant(json.daily?.sunrise?.[0], offset);
  const sunset = toInstant(json.daily?.sunset?.[0], offset);
  return {
    temperature,
    unit,
    condition: conditionFromWmo(code),
    ...(typeof high === "number" ? { high } : {}),
    ...(typeof low === "number" ? { low } : {}),
    ...(sunrise ? { sunrise } : {}),
    ...(sunset ? { sunset } : {}),
  };
}

/** Weather and place search from Open-Meteo, which needs no account or key. */
export class WeatherReader {
  private cache: { key: string; at: number; weather: Weather } | null = null;

  constructor(
    private readonly fetcher: Fetch,
    private readonly now: () => Date,
  ) {}

  async current(location: Location, unit: TemperatureUnit): Promise<Weather> {
    const key = `${location.latitude},${location.longitude},${unit}`;
    const nowMs = this.now().getTime();
    if (this.cache && this.cache.key === key && nowMs - this.cache.at < CACHE_MS) return this.cache.weather;

    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.searchParams.set("latitude", String(location.latitude));
    url.searchParams.set("longitude", String(location.longitude));
    url.searchParams.set("current", "temperature_2m,weather_code");
    url.searchParams.set("daily", "sunrise,sunset,temperature_2m_max,temperature_2m_min");
    url.searchParams.set("forecast_days", "1");
    url.searchParams.set("timezone", "auto");
    url.searchParams.set("temperature_unit", unit);
    try {
      const response = await this.fetcher(url, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const weather = weatherFromForecast((await response.json()) as ForecastJson, unit);
      this.cache = { key, at: nowMs, weather };
      return weather;
    } catch (error) {
      // An hour-old forecast is better than none when the service is briefly unreachable.
      if (this.cache && this.cache.key === key && nowMs - this.cache.at < 4 * CACHE_MS) return this.cache.weather;
      throw error;
    }
  }

  async searchPlaces(query: string): Promise<Location[]> {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", query);
    url.searchParams.set("count", "6");
    url.searchParams.set("language", "en");
    const response = await this.fetcher(url, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const json = (await response.json()) as {
      results?: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }[];
    };
    return (json.results ?? []).map((r) => ({
      name: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
      latitude: r.latitude,
      longitude: r.longitude,
    }));
  }
}
