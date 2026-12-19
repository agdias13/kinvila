import { earnsStar } from "./energy.ts";
import type { DayActivity, DayLog, IsoDate, Member, MemberProgress, Progress, Routine, Todo } from "./types.ts";

export function emptyDayLog(day: IsoDate): DayLog {
  return { day, chaptersRead: 0, remindersDone: [] };
}

export function emptyProgress(): Progress {
  return { stars: 0, starDays: [], tasksDone: 0 };
}

/**
 * Whether something counts for a person: it is theirs, or it belongs to
 * nobody in particular and so counts for everyone. Without a person, everything counts.
 */
function countsFor(owner: string | null | undefined, memberId: string | undefined): boolean {
  return memberId === undefined || owner === undefined || owner === null || owner === memberId;
}

/**
 * Everything that counts toward a day's energy, gathered from the day's data.
 * With `memberId`, only what counts for that person.
 */
export function activityFor(
  day: IsoDate,
  todos: Todo[],
  routines: Routine[],
  log: DayLog,
  memberId?: string,
): DayActivity {
  return {
    todosDone: todos.filter((t) => t.day === day && t.done && countsFor(t.memberId, memberId)).length,
    routinePunches: routines
      .filter((r) => countsFor(r.memberId, memberId))
      .reduce((sum, r) => sum + r.punchDates.filter((d) => d === day).length, 0),
    cardsCompleted: routines
      .filter((r) => countsFor(r.memberId, memberId))
      .reduce((sum, r) => sum + (r.completedDates ?? []).filter((d) => d === day).length, 0),
    chaptersRead: Array.from({ length: log.chaptersRead }, (_, i) => log.chapterOwners?.[i]).filter((owner) => countsFor(owner, memberId)).length,
    remindersDone: log.remindersDone.filter((_, i) => countsFor(log.reminderOwners?.[i], memberId)),
  };
}

/** The people who have an energy bar and stars of their own. */
export function starEarners(members: Member[]): Member[] {
  return members.filter((m) => m.kind !== "pet" && m.earnsStars === true);
}

export function memberProgress(progress: Progress, memberId: string): MemberProgress {
  return progress.members?.[memberId] ?? { stars: 0, starDays: [] };
}

/**
 * The stars that grow the farm: what every star earner has reached, so the
 * farm moves at the pace of whoever has the fewest. Before anyone earns their
 * own stars, it is the family's shared count.
 */
export function farmStars(progress: Progress, members: Member[]): number {
  const earners = starEarners(members);
  if (earners.length === 0) return progress.stars;
  return Math.min(...earners.map((m) => memberProgress(progress, m.id).stars));
}

/**
 * Gives every star earner without stars yet a starting count: the fewest any
 * other earner has, or the family's shared stars when they are the first.
 * That way a newcomer never sets the farm back.
 */
export function welcomeEarners(progress: Progress, members: Member[]): Progress {
  const earners = starEarners(members);
  const known = earners.filter((m) => progress.members?.[m.id]);
  const fresh = earners.filter((m) => !progress.members?.[m.id]);
  if (fresh.length === 0) return progress;
  const start = known.length > 0 ? Math.min(...known.map((m) => progress.members![m.id]!.stars)) : progress.stars;
  const added = Object.fromEntries(fresh.map((m) => [m.id, { stars: start, starDays: [] }]));
  return { ...progress, members: { ...progress.members, ...added } };
}

/** One person's star for a full energy bar, once a day, never taken back. */
export function awardMemberStar(progress: Progress, memberId: string, day: IsoDate, activity: DayActivity): Progress {
  const mine = memberProgress(progress, memberId);
  if (!earnsStar(activity) || mine.starDays.includes(day)) return progress;
  return { ...progress, members: { ...progress.members, [memberId]: { stars: mine.stars + 1, starDays: [...mine.starDays, day], starOn: day } } };
}

/** Whether this person earned a star on `day`, from a full bar or a full routine card: they wear it until the day turns. */
export function hasStarOn(progress: Progress, memberId: string, day: IsoDate): boolean {
  const mine = progress.members?.[memberId];
  // The day's own star is also in `starDays`, which was kept before `starOn` existed.
  return mine?.starOn === day || (mine?.starDays.includes(day) ?? false);
}

/** A star outside the daily one, such as for a full routine card: for one person, or for every star earner. `day` is when it was earned. */
export function addStar(progress: Progress, members: Member[], memberId?: string, day?: IsoDate): Progress {
  const earners = starEarners(members);
  if (earners.length === 0) return { ...progress, stars: progress.stars + 1 };
  const lucky = earners.filter((m) => memberId === undefined || m.id === memberId);
  const next = { ...progress.members };
  for (const m of lucky) {
    const mine = memberProgress(progress, m.id);
    next[m.id] = { ...mine, stars: mine.stars + 1, ...(day ? { starOn: day } : {}) };
  }
  return { ...progress, members: next };
}

/**
 * Progress after looking at a day's activity. A full energy bar earns that
 * day's star once; a star, once earned, is never taken back.
 */
export function awardStar(progress: Progress, day: IsoDate, activity: DayActivity): Progress {
  if (!earnsStar(activity) || progress.starDays.includes(day)) return progress;
  return { ...progress, stars: progress.stars + 1, starDays: [...progress.starDays, day] };
}

/** The family finished the scene and stays on it: stars keep counting, and the question is not asked again. */
export function keepFarm(progress: Progress): Progress {
  return { ...progress, farmKept: true };
}

/**
 * The family finished the scene and starts it over: everyone's stars and the
 * frogs' count go back to zero, and the scene grows again from the start.
 * Days already rewarded stay rewarded, so today's star is not earned twice.
 */
export function restartFarm(progress: Progress): Progress {
  const { farmKept: _asked, ...rest } = progress;
  return {
    ...rest,
    stars: 0,
    tasksDone: 0,
    farmLaps: (progress.farmLaps ?? 0) + 1,
    ...(progress.members
      ? { members: Object.fromEntries(Object.entries(progress.members).map(([id, mine]) => [id, { ...mine, stars: 0 }])) }
      : {}),
  };
}

/** Counts a task being finished (+1) or un-finished (-1) toward the frogs. */
export function countTask(progress: Progress, change: 1 | -1): Progress {
  return { ...progress, tasksDone: Math.max(0, progress.tasksDone + change) };
}
