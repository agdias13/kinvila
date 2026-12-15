import { describe, expect, it } from "vitest";
import { FORECAST } from "./test-fixtures.ts";
import { WeatherReader, weatherFromForecast } from "./weather.ts";

describe("weather", () => {
  it("reads a forecast and turns local sun times into instants", () => {
    expect(weatherFromForecast(FORECAST, "fahrenheit")).toEqual({
      temperature: 41.3,
      unit: "fahrenheit",
      condition: "rain",
      high: 45.1,
      low: 37.4,
      sunrise: "2026-12-15T15:50:00.000Z",
      sunset: "2026-12-16T00:19:00.000Z",
    });
    expect(() => weatherFromForecast({}, "celsius")).toThrow(/missing/);
  });

  it("asks the service for the saved place and unit, then reuses the answer", async () => {
    const asked: URL[] = [];
    let clock = new Date("2026-12-15T18:00:00Z");
    const reader = new WeatherReader(
      (async (input: URL | string) => {
        asked.push(new URL(String(input)));
        return Response.json(FORECAST);
      }) as typeof fetch,
      () => clock,
    );
    const place = { name: "Monroe", latitude: 47.86, longitude: -121.97 };
    await reader.current(place, "fahrenheit");
    await reader.current(place, "fahrenheit");
    expect(asked).toHaveLength(1);
    expect(Object.fromEntries(asked[0]!.searchParams)).toMatchObject({
      latitude: "47.86",
      longitude: "-121.97",
      temperature_unit: "fahrenheit",
      timezone: "auto",
    });
    clock = new Date("2026-12-15T18:16:00Z");
    await reader.current(place, "fahrenheit");
    expect(asked).toHaveLength(2);
  });

  it("names places with their region and country", async () => {
    const reader = new WeatherReader(
      (async () =>
        Response.json({
          results: [{ name: "Monroe", admin1: "Washington", country: "United States", latitude: 47.86, longitude: -121.97 }],
        })) as typeof fetch,
      () => new Date(),
    );
    expect(await reader.searchPlaces("monroe")).toEqual([
      { name: "Monroe, Washington, United States", latitude: 47.86, longitude: -121.97 },
    ]);
  });
});
