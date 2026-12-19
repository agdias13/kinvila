import { describe, expect, it } from "vitest";
import { isValidMonthDay } from "./birthdays.ts";
import { daysBetween, isIsoDate } from "./dates.ts";
import { activityFor, awardStar, emptyDayLog, emptyProgress } from "./day.ts";
import { completeReminder, isDue } from "./reminders.ts";
import { earnsStar, energyFor, ENERGY_MAX } from "./energy.ts";
import type { Reminder, Routine, Todo } from "./types.ts";

describe("dates", () => {
  it("counts days across months and years", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-03-01", "2026-02-27")).toBe(-2);
  });

  it("accepts only real calendar days", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-2-3")).toBe(false);
    expect(isValidMonthDay(2, 29)).toBe(true);
    expect(isValidMonthDay(4, 31)).toBe(false);
    expect(isValidMonthDay(13, 1)).toBe(false);
  });
});

describe("reminders", () => {
  const base = { id: "r", text: "x", effort: "easy" } as const;

  it("shows a one-off reminder from its due day until it is completed", () => {
    const oneOff: Reminder = { ...base, dueOn: "2026-12-20" };
    expect(isDue(oneOff, "2026-12-19")).toBe(false);
    expect(isDue(oneOff, "2026-12-20")).toBe(true);
    expect(isDue(oneOff, "2026-12-25")).toBe(true);
    expect(completeReminder(oneOff, "2026-12-25")).toBeNull();
  });

  it("brings a recurring reminder back after its interval", () => {
    const weekly: Reminder = { ...base, everyDays: 7 };
    expect(isDue(weekly, "2026-12-15")).toBe(true);
    const done = completeReminder(weekly, "2026-12-15")!;
    expect(done.lastCompleted).toBe("2026-12-15");
    expect(isDue(done, "2026-12-21")).toBe(false);
    expect(isDue(done, "2026-12-22")).toBe(true);
  });

  it("counts the interval from the day it was done, not from the day it was due", () => {
    const weekly: Reminder = { ...base, everyDays: 7, lastCompleted: "2026-12-01" };
    // Due since the 8th, done late on the 11th: it comes back a week after the 11th.
    expect(isDue(weekly, "2026-12-11")).toBe(true);
    const done = completeReminder(weekly, "2026-12-11")!;
    expect(isDue(done, "2026-12-15")).toBe(false);
    expect(isDue(done, "2026-12-17")).toBe(false);
    expect(isDue(done, "2026-12-18")).toBe(true);
  });

  it("brings a reminder back on its days of the week, and keeps a missed one until it is done", () => {
    // Mondays and Thursdays, added on Tuesday the 15th.
    const twice: Reminder = { ...base, weekdays: [1, 4], startsOn: "2026-12-15" };
    expect(isDue(twice, "2026-12-15")).toBe(false); // not for the Monday before it existed
    expect(isDue(twice, "2026-12-16")).toBe(false);
    expect(isDue(twice, "2026-12-17")).toBe(true); // Thursday
    expect(isDue(twice, "2026-12-19")).toBe(true); // Saturday: Thursday's was not done
    const done = completeReminder(twice, "2026-12-19")!;
    expect(done).toMatchObject({ weekdays: [1, 4], lastCompleted: "2026-12-19" });
    expect(isDue(done, "2026-12-19")).toBe(false);
    expect(isDue(done, "2026-12-20")).toBe(false);
    expect(isDue(done, "2026-12-21")).toBe(true); // Monday
    // Done on its own day, it is gone until the next one.
    const again = completeReminder(done, "2026-12-21")!;
    expect(isDue(again, "2026-12-21")).toBe(false);
    expect(isDue(again, "2026-12-23")).toBe(false);
    expect(isDue(again, "2026-12-24")).toBe(true);
    // Left for weeks, it is still one reminder.
    expect(isDue(again, "2027-02-10")).toBe(true);
    // Every day of the week is every day.
    const daily: Reminder = { ...base, weekdays: [0, 1, 2, 3, 4, 5, 6], startsOn: "2026-12-15" };
    expect(isDue(daily, "2026-12-15")).toBe(true);
    expect(isDue(completeReminder(daily, "2026-12-15")!, "2026-12-16")).toBe(true);
  });
});

describe("day activity and stars", () => {
  const day = "2026-12-15";
  const todo = (id: string, done: boolean, d = day): Todo => ({ id, text: id, done, day: d });
  const card = (id: string, punchDates: string[]): Routine => ({
    id,
    text: id,
    punchesToComplete: 10,
    punches: punchDates.length,
    cardsCompleted: 0,
    punchDates,
  });

  it("gathers only what was done on the day", () => {
    const activity = activityFor(
      day,
      [todo("a", true), todo("b", false), todo("c", true, "2026-12-14")],
      [card("walk", ["2026-12-14", day]), card("stretch", [day]), card("other", ["2026-12-14"])],
      { day, chaptersRead: 2, remindersDone: ["hard"] },
    );
    expect(activity).toEqual({ todosDone: 1, routinePunches: 2, cardsCompleted: 0, chaptersRead: 2, remindersDone: ["hard"] });
  });

  it("fills the bar with a routine card completed that day, and only that day", () => {
    const full = { ...card("walk", [day]), completedDates: ["2026-12-14", day] };
    const activity = activityFor(day, [], [full], { day, chaptersRead: 0, remindersDone: [] });
    expect(activity.cardsCompleted).toBe(1);
    expect(energyFor(activity)).toBe(ENERGY_MAX);
    expect(earnsStar(activity)).toBe(true);
    const before = activityFor("2026-12-13", [], [full], { day: "2026-12-13", chaptersRead: 0, remindersDone: [] });
    expect(before.cardsCompleted).toBe(0);
  });

  it("awards one star per full day and never removes it", () => {
    const full = activityFor(day, ["a", "b", "c", "d"].map((id) => todo(id, true)), [], emptyDayLog(day));
    const once = awardStar(emptyProgress(), day, full);
    expect(once).toMatchObject({ stars: 1, starDays: [day] });
    expect(awardStar(once, day, full)).toBe(once);
    const emptied = activityFor(day, [], [], emptyDayLog(day));
    expect(awardStar(once, day, emptied)).toBe(once);
  });
});
