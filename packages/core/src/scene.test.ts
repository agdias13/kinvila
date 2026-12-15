import { describe, expect, it } from "vitest";
import {
  findStart,
  frogSpotsFor,
  inPolygon,
  nearestWalkable,
  randomPointIn,
  staysInPolygon,
  frogCount,
  isPathClear,
  isWalkable,
  nextUnlock,
  pickStrollPath,
  pickStrollTarget,
  visibleObjects,
  type SceneDef,
} from "./scene.ts";

const scene: SceneDef = {
  id: "test",
  name: "Test",
  width: 1000,
  height: 600,
  ground: "ground.jpg",
  walkable: {
    bounds: { x: 100, y: 100, w: 800, h: 400 },
    blocked: [{ shape: "ellipse", cx: 250, cy: 400, rx: 100, ry: 60 }],
  },
  objects: [
    { id: "house", name: "House", image: "h.png", x: 500, y: 300, w: 200, h: 200, footprint: { w: 160, h: 80 } },
    { id: "garden", name: "Garden", image: "g.png", x: 750, y: 300, w: 150, h: 120, footprint: { w: 140, h: 90 }, unlockStars: 3 },
    { id: "pier", name: "Pier", image: "p.png", x: 300, y: 420, w: 120, h: 80, flat: true, unlockStars: 10 },
  ],
  exits: [],
  eventsCorner: "bottom-right",
};

/** A repeatable stand-in for Math.random. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("scene", () => {
  it("shows objects as the family earns stars and never hides them again", () => {
    expect(visibleObjects(scene, 0).map((o) => o.id)).toEqual(["house"]);
    expect(visibleObjects(scene, 3).map((o) => o.id)).toEqual(["house", "garden"]);
    expect(visibleObjects(scene, 50).map((o) => o.id)).toEqual(["house", "garden", "pier"]);
    expect(nextUnlock(scene, 0)?.id).toBe("garden");
    expect(nextUnlock(scene, 5)?.id).toBe("pier");
    expect(nextUnlock(scene, 10)).toBeUndefined();
  });

  it("keeps characters in bounds, out of the pond and off object footprints", () => {
    const start = visibleObjects(scene, 0);
    expect(isWalkable(scene, start, { x: 600, y: 450 })).toBe(true);
    expect(isWalkable(scene, start, { x: 50, y: 450 })).toBe(false);
    expect(isWalkable(scene, start, { x: 250, y: 400 })).toBe(false);
    expect(isWalkable(scene, start, { x: 500, y: 260 })).toBe(false);
    expect(isWalkable(scene, start, { x: 500, y: 310 })).toBe(true);
    expect(isWalkable(scene, start, { x: 500, y: 310 }, 20)).toBe(false);
  });

  it("blocks an object's ground only once it is unlocked", () => {
    const spot = { x: 750, y: 260 };
    expect(isWalkable(scene, visibleObjects(scene, 0), spot)).toBe(true);
    expect(isWalkable(scene, visibleObjects(scene, 3), spot)).toBe(false);
    // A flat object has no footprint: characters walk over it.
    expect(isWalkable(scene, visibleObjects(scene, 50), { x: 420, y: 480 })).toBe(true);
  });

  it("refuses straight walks that cross an obstacle", () => {
    const visible = visibleObjects(scene, 0);
    expect(isPathClear(scene, visible, { x: 300, y: 200 }, { x: 700, y: 200 })).toBe(true);
    expect(isPathClear(scene, visible, { x: 300, y: 260 }, { x: 700, y: 260 })).toBe(false);
  });

  it("picks stroll targets that are always reachable", () => {
    const visible = visibleObjects(scene, 3);
    const random = seeded(7);
    let at = findStart(scene, visible, random);
    expect(isWalkable(scene, visible, at, 24)).toBe(true);
    let moved = 0;
    for (let i = 0; i < 200; i++) {
      const to = pickStrollTarget(scene, visible, at, random);
      if (!to) continue;
      expect(isPathClear(scene, visible, at, to, 24)).toBe(true);
      at = to;
      moved++;
    }
    expect(moved).toBeGreaterThan(100);
  });

  it("adds a frog for every three finished tasks", () => {
    expect([0, 2, 3, 8, 9, 75].map(frogCount)).toEqual([0, 0, 1, 2, 3, 25]);
    expect(frogCount(-4)).toBe(0);
  });

  it("finds the nearest place to step aside to", () => {
    const all = visibleObjects(scene, 3);
    const inGarden = { x: 750, y: 260 };
    expect(isWalkable(scene, all, inGarden)).toBe(false);
    const out = nearestWalkable(scene, all, inGarden, 20);
    expect(isWalkable(scene, all, out, 20)).toBe(true);
    expect(Math.hypot(out.x - inGarden.x, out.y - inGarden.y)).toBeLessThan(140);
    expect(nearestWalkable(scene, all, { x: 600, y: 450 })).toEqual({ x: 600, y: 450 });
  });

  it("keeps wandering animals inside their patch", () => {
    // An L-shaped patch: the straight line between its two ends leaves it.
    const patch = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 40 },
      { x: 40, y: 40 },
      { x: 40, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(inPolygon(patch, { x: 20, y: 80 })).toBe(true);
    expect(inPolygon(patch, { x: 80, y: 80 })).toBe(false);
    expect(staysInPolygon(patch, { x: 10, y: 10 }, { x: 90, y: 20 })).toBe(true);
    expect(staysInPolygon(patch, { x: 20, y: 90 }, { x: 90, y: 20 })).toBe(false);
    const random = seeded(7);
    for (let i = 0; i < 50; i++) expect(inPolygon(patch, randomPointIn(patch, random))).toBe(true);
  });

  it("moves frogs when an object changes the ground under them", () => {
    const pond: SceneDef = {
      ...scene,
      frogSpots: [
        { x: 1, y: 1 },
        { x: 2, y: 2 },
        { x: 3, y: 3 },
      ],
      objects: scene.objects.map((o) => (o.id === "pier" ? { ...o, movesFrogs: [{ frog: 2, to: { x: 20, y: 20 } }] } : o)),
    };
    expect(frogSpotsFor(pond, visibleObjects(pond, 0))[1]).toEqual({ x: 2, y: 2 });
    expect(frogSpotsFor(pond, visibleObjects(pond, 10))).toEqual([
      { x: 1, y: 1 },
      { x: 20, y: 20 },
      { x: 3, y: 3 },
    ]);
  });

  it("plans strolls in straight legs for characters that only face four ways", () => {
    const all = visibleObjects(scene, 3);
    const random = seeded(11);
    const from = { x: 600, y: 450 };
    for (let i = 0; i < 30; i++) {
      const path = pickStrollPath(scene, all, from, random);
      if (!path) continue;
      const [corner, to] = path as [typeof from, typeof from];
      expect(corner.x === from.x || corner.y === from.y).toBe(true);
      expect(corner.x === to.x || corner.y === to.y).toBe(true);
      expect(isPathClear(scene, all, from, corner, 24)).toBe(true);
      expect(isPathClear(scene, all, corner, to, 24)).toBe(true);
    }
  });
});
