import { describe, expect, it } from "vitest";
import { dashboardDay, earnsStar, energyFor, ENERGY_MAX } from "./energy.ts";
import type { DayActivity } from "./types.ts";

const none: DayActivity = { todosDone: 0, chaptersRead: 0, routinePunches: 0, remindersDone: [] };

describe("energyFor", () => {
  it("starts empty", () => {
    expect(energyFor(none)).toBe(0);
  });

  it("adds up every kind of activity", () => {
    expect(
      energyFor({ todosDone: 1, chaptersRead: 1, routinePunches: 1, remindersDone: ["easy", "hard"] }),
    ).toBe(25 + 15 + 20 + 10 + 30);
  });

  it("fills the bar with four todos and never overflows", () => {
    expect(energyFor({ ...none, todosDone: 4 })).toBe(ENERGY_MAX);
    expect(energyFor({ ...none, todosDone: 9 })).toBe(ENERGY_MAX);
    expect(earnsStar({ ...none, todosDone: 4 })).toBe(true);
    expect(earnsStar({ ...none, todosDone: 3 })).toBe(false);
  });
});

describe("dashboardDay", () => {
  it("keeps the previous day until the morning reset", () => {
    expect(dashboardDay({ year: 2026, month: 3, day: 1, hour: 5 })).toBe("2026-02-28");
    expect(dashboardDay({ year: 2026, month: 3, day: 1, hour: 6 })).toBe("2026-03-01");
    expect(dashboardDay({ year: 2027, month: 1, day: 1, hour: 0 })).toBe("2026-12-31");
  });
});
