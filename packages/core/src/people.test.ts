import { describe, expect, it } from "vitest";
import { activityFor, addStar, awardMemberStar, emptyDayLog, emptyProgress, farmStars, hasStarOn, keepFarm, restartFarm, starEarners, welcomeEarners } from "./day.ts";
import { energyFor } from "./energy.ts";
import type { Member, Routine, Todo } from "./types.ts";

const day = "2026-12-15";
const ana: Member = { id: "ana", name: "Ana", kind: "adult", earnsStars: true };
const leo: Member = { id: "leo", name: "Leo", kind: "child", earnsStars: true };
const baby: Member = { id: "bia", name: "Bia", kind: "child" };
const cat: Member = { id: "cat", name: "Mia", kind: "pet", earnsStars: true };
const family = [ana, leo, baby, cat];

const todo = (id: string, memberId?: string): Todo => ({ id, text: id, done: true, day, ...(memberId ? { memberId } : {}) });

describe("energy and stars per person", () => {
  it("counts a person's own things and the ones shared by everyone", () => {
    const todos = [todo("a", "ana"), todo("b", "leo"), todo("c"), todo("d", "bia")];
    const routines: Routine[] = [
      { id: "r", text: "walk", memberId: "leo", punchesToComplete: 5, punches: 1, cardsCompleted: 0, punchDates: [day] },
    ];
    const log = { ...emptyDayLog(day), chaptersRead: 2, chapterOwners: ["ana", null], remindersDone: ["hard" as const], reminderOwners: ["leo"] };
    // Ana: her todo, the shared todo, her chapter and the shared chapter.
    expect(energyFor(activityFor(day, todos, routines, log, "ana"))).toBe(25 + 25 + 15 + 15);
    // Leo: his todo, the shared todo, his routine punch, the shared chapter and his reminder.
    expect(energyFor(activityFor(day, todos, routines, log, "leo"))).toBe(100);
    // Without a person, everything counts, as before the family is set up.
    expect(activityFor(day, todos, routines, log).todosDone).toBe(4);
  });

  it("lets only people who take part earn stars", () => {
    expect(starEarners(family).map((m) => m.id)).toEqual(["ana", "leo"]);
  });

  it("grows the farm at the pace of whoever has the fewest stars", () => {
    const progress = { ...emptyProgress(), stars: 9, members: { ana: { stars: 7, starDays: [] }, leo: { stars: 4, starDays: [] } } };
    expect(farmStars(progress, family)).toBe(4);
    expect(farmStars(progress, [baby, cat])).toBe(9);
  });

  it("starts newcomers where the farm already is", () => {
    const first = welcomeEarners({ ...emptyProgress(), stars: 6 }, [ana]);
    expect(first.members).toEqual({ ana: { stars: 6, starDays: [] } });
    const ahead = { ...first, members: { ana: { stars: 10, starDays: [] } } };
    const second = welcomeEarners(ahead, [ana, leo]);
    expect(second.members!.leo!.stars).toBe(10);
    expect(farmStars(second, [ana, leo])).toBe(10);
    expect(welcomeEarners(second, [ana, leo])).toBe(second);
  });

  it("gives each person one star a day for a full bar", () => {
    const full = { todosDone: 4, chaptersRead: 0, routinePunches: 0, remindersDone: [] };
    const once = awardMemberStar(emptyProgress(), "ana", day, full);
    expect(once.members!.ana).toEqual({ stars: 1, starDays: [day], starOn: day });
    // They wear that star for the day, and not the next.
    expect(hasStarOn(once, "ana", day)).toBe(true);
    expect(hasStarOn(once, "ana", "2026-12-18")).toBe(false);
    expect(hasStarOn(once, "leo", day)).toBe(false);
    // A day's star recorded before `starOn` was kept still shows.
    expect(hasStarOn({ ...emptyProgress(), members: { ana: { stars: 1, starDays: [day] } } }, "ana", day)).toBe(true);
    // A star for a full routine card counts the same way.
    expect(hasStarOn(addStar(once, [{ id: "leo", name: "Leo", kind: "adult", earnsStars: true }], "leo", day), "leo", day)).toBe(true);
    expect(awardMemberStar(once, "ana", day, full)).toBe(once);
    expect(awardMemberStar(once, "leo", day, { ...full, todosDone: 1 })).toBe(once);
  });

  it("hands out a routine card's star to its owner, or to everyone when it is shared", () => {
    const start = welcomeEarners(emptyProgress(), family);
    expect(addStar(start, family, "leo").members).toMatchObject({ ana: { stars: 0 }, leo: { stars: 1 } });
    expect(addStar(start, family).members).toMatchObject({ ana: { stars: 1 }, leo: { stars: 1 } });
    expect(addStar(emptyProgress(), [baby]).stars).toBe(1);
  });

  it("starts a finished farm over without giving today's star twice, and remembers the lap", () => {
    const day = "2026-12-17";
    const full = { todosDone: 4, chaptersRead: 0, routinePunches: 0, remindersDone: [] };
    let progress = awardMemberStar({ ...emptyProgress(), stars: 3, tasksDone: 12 }, "ana", day, full);
    progress = keepFarm({ ...progress, members: { ...progress.members, leo: { stars: 60, starDays: [] } } });
    expect(progress.farmKept).toBe(true);

    const again = restartFarm(progress);
    expect(again).toMatchObject({ stars: 0, tasksDone: 0, farmLaps: 1, members: { ana: { stars: 0, starDays: [day] }, leo: { stars: 0 } } });
    expect(again.farmKept).toBeUndefined();
    // The same day's full bar was already rewarded.
    expect(awardMemberStar(again, "ana", day, full)).toBe(again);
    expect(restartFarm(again).farmLaps).toBe(2);
  });
});
