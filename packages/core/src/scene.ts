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
  /**
   * The object swims, such as a whale: it drifts slowly sideways by `distance` map units and back,
   * bobbing as it goes, and now and then sends up `spout`, a picture placed from the object's
   * top-left corner. Always drawn over characters, since it is out at sea.
   */
  swims?: { distance: number; spout?: { image: string; x: number; y: number; w: number; h: number } };
  /** Small animals that live in the object. The engine knows how each kind moves; the art comes with the scene. */
  residents?: Residents;
  /**
   * Frogs that sit somewhere else once this object is there, because it changes
   * the ground under them. `frog` counts from 1, in the order frogs arrive.
   */
  movesFrogs?: { frog: number; to: Point }[];
}

/** Points are measured from the object's anchor, so they move with it. */
export type Residents =
  | { kind: "hens"; count: number; /** The patch of ground they wander on. */ area: Point[] }
  | { kind: "bees"; count: number; /** The middle of the air they fly in, and how far they stray from it. */ center: Point; reach: Point };

export interface SceneExit {
  id: string;
  /** Where the exit's marker sits on the map. */
  x: number;
  y: number;
  /** The scene it leads to, once one exists. */
  to?: string;
  /** Which way an open exit's arrow points, the way the path goes. Right when left out. */
  arrow?: "up" | "down" | "left" | "right";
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
  /** Patches of open water where a fish can poke its head out. */
  fishSpots?: Point[];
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

/**
 * Like `pickStrollTarget`, but the walk goes along one axis and then the other,
 * for characters drawn facing only up, down and sideways. Returns the corner
 * and the destination, or `null` when the tries run out.
 */
export function pickStrollPath(
  scene: SceneDef,
  visible: SceneObject[],
  from: Point,
  random: () => number,
  options: { reach?: number; margin?: number; tries?: number } = {},
): Point[] | null {
  const { reach = 520, margin = 24, tries = 14 } = options;
  for (let i = 0; i < tries; i++) {
    const to = { x: from.x + (random() * 2 - 1) * reach, y: from.y + (random() * 2 - 1) * reach * 0.7 };
    const corners = [
      { x: to.x, y: from.y },
      { x: from.x, y: to.y },
    ];
    if (random() < 0.5) corners.reverse();
    for (const corner of corners) {
      if (isPathClear(scene, visible, from, corner, margin) && isPathClear(scene, visible, corner, to, margin)) {
        return [corner, to];
      }
    }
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

/**
 * The nearest point a character can stand on, searching outward in rings.
 * Used to step aside when something appears where a character is standing.
 */
export function nearestWalkable(scene: SceneDef, visible: SceneObject[], from: Point, margin = 24): Point {
  if (isWalkable(scene, visible, from, margin)) return from;
  for (let radius = 20; radius <= 1200; radius += 20) {
    const steps = Math.max(8, Math.round(radius / 8));
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const p = { x: from.x + Math.cos(angle) * radius, y: from.y + Math.sin(angle) * radius };
      if (isWalkable(scene, visible, p, margin)) return p;
    }
  }
  return findStart(scene, visible, Math.random, margin);
}

/** Whether a point lies inside a polygon. */
export function inPolygon(polygon: Point[], p: Point): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Whether a straight walk between two points stays inside a polygon. */
export function staysInPolygon(polygon: Point[], from: Point, to: Point): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 6));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!inPolygon(polygon, { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })) return false;
  }
  return true;
}

/** A random point inside a polygon, or its first corner if the tries run out. */
export function randomPointIn(polygon: Point[], random: () => number): Point {
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let i = 0; i < 60; i++) {
    const p = { x: x0 + random() * (x1 - x0), y: y0 + random() * (y1 - y0) };
    if (inPolygon(polygon, p)) return p;
  }
  return polygon[0]!;
}

/** Where each frog sits, given what is in the scene: some objects move the frogs near them. */
export function frogSpotsFor(scene: SceneDef, visible: SceneObject[]): Point[] {
  const spots = [...(scene.frogSpots ?? [])];
  for (const object of visible) {
    for (const move of object.movesFrogs ?? []) {
      if (move.frog >= 1 && move.frog <= spots.length) spots[move.frog - 1] = move.to;
    }
  }
  return spots;
}

/** How many finished tasks bring one more frog to the pond. */
export const TASKS_PER_FROG = 3;
/** Frog milestones: the tenth frog wears a crown, the twenty-fifth plays the banjo. */
export const KING_FROG_AT = 10;
export const BANJO_FROG_AT = 25;

export function frogCount(tasksDone: number): number {
  return Math.max(0, Math.floor(tasksDone / TASKS_PER_FROG));
}
