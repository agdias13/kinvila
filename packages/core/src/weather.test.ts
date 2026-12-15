import { describe, expect, it } from "vitest";
import { conditionFromWmo, dayPhase } from "./weather.ts";

describe("weather", () => {
  it("groups WMO codes into scene conditions", () => {
    expect(
      [0, 1, 2, 3, 45, 48, 51, 57, 61, 67, 71, 77, 80, 82, 85, 86, 95, 99].map(conditionFromWmo),
    ).toEqual([
      "clear", "partly-cloudy", "partly-cloudy", "cloudy", "fog", "fog", "drizzle", "drizzle", "rain", "rain",
      "snow", "snow", "rain", "rain", "snow", "snow", "thunderstorm", "thunderstorm",
    ]);
    expect(conditionFromWmo(1234)).toBe("cloudy");
  });

  it("finds the part of the day from sunrise and sunset", () => {
    const sun = { sunrise: "2026-12-15T15:50:00Z", sunset: "2026-12-16T00:20:00Z" };
    const at = (iso: string) => dayPhase(Date.parse(iso), sun, 0);
    expect(at("2026-12-15T14:00:00Z")).toBe("night");
    expect(at("2026-12-15T15:30:00Z")).toBe("dawn");
    expect(at("2026-12-15T16:34:00Z")).toBe("dawn");
    expect(at("2026-12-15T16:35:00Z")).toBe("day");
    expect(at("2026-12-15T23:34:00Z")).toBe("day");
    expect(at("2026-12-15T23:40:00Z")).toBe("dusk");
    expect(at("2026-12-16T00:49:00Z")).toBe("dusk");
    expect(at("2026-12-16T00:50:00Z")).toBe("night");
  });

  it("falls back to fixed hours without sun times", () => {
    expect([3, 6.5, 12, 18, 22].map((h) => dayPhase(0, {}, h))).toEqual(["night", "dawn", "day", "dusk", "night"]);
  });
});
