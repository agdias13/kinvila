import { describe, expect, it } from "vitest";
import { birthdaysToday, occurrenceIn, upcomingBirthdays } from "./birthdays.ts";
import type { Birthday } from "./types.ts";

const ana: Birthday = { id: "1", name: "Ana", month: 12, day: 20, year: 1990 };
const leo: Birthday = { id: "2", name: "Leo", month: 1, day: 3 };
const leap: Birthday = { id: "3", name: "Bia", month: 2, day: 29, year: 2020 };

describe("birthdays", () => {
  it("finds today's birthdays and the age being celebrated", () => {
    const [hit] = birthdaysToday([ana, leo], "2026-12-20");
    expect(hit?.birthday.name).toBe("Ana");
    expect(hit?.turning).toBe(36);
    expect(birthdaysToday([ana, leo], "2026-12-21")).toEqual([]);
  });

  it("looks ahead across the new year, soonest first", () => {
    const next = upcomingBirthdays([leo, ana], "2026-12-15", 30);
    expect(next.map((o) => [o.birthday.name, o.date, o.daysAway])).toEqual([
      ["Ana", "2026-12-20", 5],
      ["Leo", "2027-01-03", 19],
    ]);
  });

  it("celebrates Feb 29 on Feb 28 in non-leap years", () => {
    expect(occurrenceIn(leap, 2027)).toBe("2027-02-28");
    expect(occurrenceIn(leap, 2028)).toBe("2028-02-29");
    expect(birthdaysToday([leap], "2027-02-28")[0]?.turning).toBe(7);
  });
});
