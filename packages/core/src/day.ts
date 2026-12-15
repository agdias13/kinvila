import { earnsStar } from "./energy.ts";
import type { DayActivity, DayLog, IsoDate, Progress, Routine, Todo } from "./types.ts";

export function emptyDayLog(day: IsoDate): DayLog {
  return { day, chaptersRead: 0, remindersDone: [] };
}

export function emptyProgress(): Progress {
  return { stars: 0, starDays: [], tasksDone: 0 };
}

/** Everything that counts toward a day's energy, gathered from the day's data. */
export function activityFor(
  day: IsoDate,
  todos: Todo[],
  routines: Routine[],
  log: DayLog,
): DayActivity {
  return {
    todosDone: todos.filter((t) => t.day === day && t.done).length,
    routinePunches: routines.reduce((sum, r) => sum + r.punchDates.filter((d) => d === day).length, 0),
    chaptersRead: log.chaptersRead,
    remindersDone: log.remindersDone,
  };
}

/**
 * Progress after looking at a day's activity. A full energy bar earns that
 * day's star once; a star, once earned, is never taken back.
 */
export function awardStar(progress: Progress, day: IsoDate, activity: DayActivity): Progress {
  if (!earnsStar(activity) || progress.starDays.includes(day)) return progress;
  return { ...progress, stars: progress.stars + 1, starDays: [...progress.starDays, day] };
}

/** Counts a task being finished (+1) or un-finished (-1) toward the frogs. */
export function countTask(progress: Progress, change: 1 | -1): Progress {
  return { ...progress, tasksDone: Math.max(0, progress.tasksDone + change) };
}
