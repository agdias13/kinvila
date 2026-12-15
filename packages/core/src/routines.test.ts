import { describe, expect, it } from "vitest";
import { newRoutine, punch, streak, undoablePunches, unpunch } from "./routines.ts";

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

  it("punches holes and starts a new card when one is full", () => {
    let routine = newRoutine({ id: "r", text: "x", punchesToComplete: 3 });
    let result = punch(routine, day);
    expect(result).toMatchObject({ completedCard: false, routine: { punches: 1 } });
    result = punch(result.routine, day);
    result = punch(result.routine, day);
    expect(result).toMatchObject({
      completedCard: true,
      routine: { punches: 0, cardsCompleted: 1, punchDates: [day, day, day] },
    });
    routine = punch(result.routine, "2026-12-16").routine;
    expect(routine).toMatchObject({ punches: 1, cardsCompleted: 1 });
  });

  it("undoes only today's punches on the current card", () => {
    const yesterday = punch(newRoutine({ id: "r", text: "x", punchesToComplete: 3 }), "2026-12-14").routine;
    expect(unpunch(yesterday, day)).toBeNull();

    const today = punch(yesterday, day).routine;
    expect(undoablePunches(today, day)).toBe(1);
    expect(unpunch(today, day)).toMatchObject({ punches: 1, punchDates: ["2026-12-14"] });

    const completed = punch(today, day);
    expect(completed.completedCard).toBe(true);
    expect(unpunch(completed.routine, day)).toBeNull();
  });

  it("counts a streak of days in a row up to today or yesterday", () => {
    const routine = { ...newRoutine({ id: "r", text: "x" }), punchDates: ["2026-12-10", "2026-12-13", "2026-12-14", "2026-12-14", "2026-12-15"] };
    expect(streak(routine, "2026-12-15")).toBe(3);
    expect(streak(routine, "2026-12-16")).toBe(3);
    expect(streak(routine, "2026-12-17")).toBe(0);
    expect(streak(newRoutine({ id: "e", text: "x" }), day)).toBe(0);
  });
});
