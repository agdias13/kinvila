/** A point on a scene's map, in map units. */
export interface Point {
  x: number;
  y: number;
}

/** A patch of ground nothing can walk on. */
export type Blocked =
  | { shape: "rect"; x: number; y: number; w: number; h: number }
  | { shape: "ellipse"; cx: number; cy: number; rx: number; ry: number };

export interface SceneObject {
  id: string;
  /** Shown to the family when the object is unlocked. */
  name: string;
  image: string;
  /** Where the object touches the ground: the bottom center of its image. */
  x: number;
  y: number;
  /** Drawn size in map units. */
  w: number;
  h: number;
  /**
   * The ground the object stands on, measured from its anchor: `w` wide,
   * centered, reaching `h` up from the anchor. Characters walk around it.
   */
  footprint?: { w: number; h: number };
  /** Lies flat on the ground (a pier, a rug): characters are always drawn over it. */
  flat?: boolean;
  /** Total stars the family needs before this object appears. Always there when left out. */
  unlockStars?: number;
}

export interface SceneExit {
  id: string;
  /** Where the exit's marker sits on the map. */
  x: number;
  y: number;
  /** The scene it leads to, once one exists. */
  to?: string;
}

/** A scene described entirely as data: the engine draws whatever this says. */
export interface SceneDef {
  id: string;
  name: string;
  width: number;
  height: number;
  ground: string;
  objects: SceneObject[];
  walkable: {
    /** Characters stay inside this rectangle. */
    bounds: { x: number; y: number; w: number; h: number };
    /** Water, cliffs and other ground that is always off limits. */
    blocked: Blocked[];
  };
  /** The open water where fish swim. */
  pond?: { cx: number; cy: number; rx: number; ry: number };
  /** Where frogs sit, in the order they arrive. The scene shows at most this many. */
  frogSpots?: Point[];
  /** The object whose unlocking brings fish to the pond. */
  fishWith?: string;
  /** Where the birthday balloon points. */
  mailbox?: Point;
  exits: SceneExit[];
  /** The corner the events card covers; nothing unlockable may be placed under it. */
  eventsCorner: "bottom-right" | "bottom-left" | "top-right";
}

/** The objects the family can see with this many stars. */
export function visibleObjects(scene: SceneDef, stars: number): SceneObject[] {
  return scene.objects.filter((o) => o.unlockStars === undefined || stars >= o.unlockStars);
}

/** The next object still to be unlocked, if any. */
export function nextUnlock(scene: SceneDef, stars: number): SceneObject | undefined {
  return scene.objects
    .filter((o) => o.unlockStars !== undefined && stars < o.unlockStars)
    .sort((a, b) => a.unlockStars! - b.unlockStars!)[0];
}

function inBlocked(b: Blocked, p: Point, margin: number): boolean {
  if (b.shape === "rect") {
    return p.x >= b.x - margin && p.x <= b.x + b.w + margin && p.y >= b.y - margin && p.y <= b.y + b.h + margin;
  }
  const dx = (p.x - b.cx) / (b.rx + margin);
  const dy = (p.y - b.cy) / (b.ry + margin);
  return dx * dx + dy * dy <= 1;
}

function footprintOf(o: SceneObject): Blocked | null {
  if (!o.footprint) return null;
  return { shape: "rect", x: o.x - o.footprint.w / 2, y: o.y - o.footprint.h, w: o.footprint.w, h: o.footprint.h };
}

/**
 * Whether a character can stand at a point: inside the scene's bounds, off the
 * blocked ground and clear of every visible object's footprint. `margin` keeps
 * that much distance from obstacles.
 */
export function isWalkable(scene: SceneDef, visible: SceneObject[], p: Point, margin = 0): boolean {
  const { bounds, blocked } = scene.walkable;
  if (p.x < bounds.x || p.x > bounds.x + bounds.w || p.y < bounds.y || p.y > bounds.y + bounds.h) return false;
  if (blocked.some((b) => inBlocked(b, p, margin))) return false;
  for (const object of visible) {
    const foot = footprintOf(object);
    if (foot && inBlocked(foot, p, margin)) return false;
  }
  return true;
}

/** Whether a straight walk between two points stays on walkable ground. */
export function isPathClear(scene: SceneDef, visible: SceneObject[], from: Point, to: Point, margin = 0): boolean {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(distance / 12));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable(scene, visible, { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, margin)) {
      return false;
    }
  }
  return true;
}

/**
 * Picks somewhere to stroll to from `from`: a random nearby point that can be
 * reached in a straight line. Returns `null` when the tries run out, in which
 * case the character simply waits a little longer.
 */
export function pickStrollTarget(
  scene: SceneDef,
  visible: SceneObject[],
  from: Point,
  random: () => number,
  options: { reach?: number; margin?: number; tries?: number } = {},
): Point | null {
  const { reach = 520, margin = 24, tries = 14 } = options;
  for (let i = 0; i < tries; i++) {
    const angle = random() * Math.PI * 2;
    const distance = reach * (0.25 + random() * 0.75);
    const to = { x: from.x + Math.cos(angle) * distance, y: from.y + Math.sin(angle) * distance * 0.7 };
    if (isPathClear(scene, visible, from, to, margin)) return to;
  }
  return null;
}

/** A walkable point to start from, scanning outward from the middle of the scene. */
export function findStart(scene: SceneDef, visible: SceneObject[], random: () => number, margin = 24): Point {
  const { bounds } = scene.walkable;
  for (let i = 0; i < 200; i++) {
    const p = { x: bounds.x + random() * bounds.w, y: bounds.y + random() * bounds.h };
    if (isWalkable(scene, visible, p, margin)) return p;
  }
  return { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 };
}

/** How many finished tasks bring one more frog to the pond. */
export const TASKS_PER_FROG = 3;
/** Frog milestones: the tenth frog wears a crown, the twenty-fifth plays the banjo. */
export const KING_FROG_AT = 10;
export const BANJO_FROG_AT = 25;

export function frogCount(tasksDone: number): number {
  return Math.max(0, Math.floor(tasksDone / TASKS_PER_FROG));
}
