import { describe, expect, it } from "vitest";
import { nextDue } from "./reminders.ts";
import type { Reminder } from "./types.ts";

const base: Reminder = { id: "r", text: "Water the plants", effort: "easy" };

describe("nextDue", () => {
  it("is today for one that is due or overdue", () => {
    expect(nextDue(base, "2026-12-21")).toBe("2026-12-21");
    expect(nextDue({ ...base, dueOn: "2026-12-20" }, "2026-12-21")).toBe("2026-12-21");
  });
  it("is the date of a one-off ahead", () => {
    expect(nextDue({ ...base, dueOn: "2027-01-13" }, "2026-12-21")).toBe("2027-01-13");
  });
  it("counts the days of a repeating one from when it was last done", () => {
    expect(nextDue({ ...base, everyDays: 7, lastCompleted: "2026-12-20" }, "2026-12-21")).toBe("2026-12-27");
  });
  it("finds the next of its days of the week", () => {
    // 2026-12-21 is a Monday; done today, the next Monday or Thursday is Thursday.
    expect(nextDue({ ...base, weekdays: [1, 4], startsOn: "2026-12-01", lastCompleted: "2026-12-21" }, "2026-12-21")).toBe("2026-12-24");
  });
});
