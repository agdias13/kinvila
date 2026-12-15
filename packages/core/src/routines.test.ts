import { describe, expect, it } from "vitest";
import { newRoutine, punch, punchedToday, streak, unpunch } from "./routines.ts";

const day = "2026-12-15";

describe("routine punch cards", () => {
  it("starts with an empty ten-hole card", () => {
    expect(newRoutine({ id: "r", text: "Meditate" })).toEqual({
      id: "r",
      text: "Meditate",
      punchesToComplete: 10,
      punches: 0,
      cardsCompleted: 0,
      punchDates: [],
    });
  });

  it("punches one hole a day and starts a new card when one is full", () => {
    const days = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"];
    let routine = newRoutine({ id: "r", text: "x", punchesToComplete: 5 });
    let completed = false;
    for (const d of days) {
      expect(punchedToday(routine, d)).toBe(false);
      ({ routine, completedCard: completed } = punch(routine, d));
      expect(punchedToday(routine, d)).toBe(true);
    }
    expect(completed).toBe(true);
    expect(routine).toMatchObject({ punches: 0, cardsCompleted: 1, punchDates: days });
    expect(punch(routine, "2026-12-16").routine).toMatchObject({ punches: 1, cardsCompleted: 1 });
  });

  it("undoes only today's punch, and never one that completed a card", () => {
    const yesterday = punch(newRoutine({ id: "r", text: "x", punchesToComplete: 5 }), "2026-12-14").routine;
    expect(unpunch(yesterday, day)).toBeNull();

    const today = punch(yesterday, day).routine;
    expect(unpunch(today, day)).toMatchObject({ punches: 1, punchDates: ["2026-12-14"] });

    const almostFull = { ...today, punches: 4 };
    const completed = punch(almostFull, "2026-12-16");
    expect(completed.completedCard).toBe(true);
    expect(unpunch(completed.routine, "2026-12-16")).toBeNull();
  });

  it("counts a streak of days in a row up to today or yesterday", () => {
    const routine = { ...newRoutine({ id: "r", text: "x" }), punchDates: ["2026-12-10", "2026-12-13", "2026-12-14", "2026-12-15"] };
    expect(streak(routine, "2026-12-15")).toBe(3);
    expect(streak(routine, "2026-12-16")).toBe(3);
    expect(streak(routine, "2026-12-17")).toBe(0);
    expect(streak(newRoutine({ id: "e", text: "x" }), day)).toBe(0);
  });
});
