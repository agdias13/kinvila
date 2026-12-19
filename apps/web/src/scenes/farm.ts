import type { SceneDef } from "@kinvila/core";
import type { CharacterSheet } from "../characters.ts";

const art = (name: string) => `/scenes/farm/${name}.webp`;

/**
 * The farm: the first scene. Everything here is data. This farm grows up to
 * the orchard; the hosted Kinvila carries on from there with more of it. Sizes and positions are
 * in map units; an object's position is where its bottom center touches the
 * ground.
 */
export const farm: SceneDef = {
  id: "farm",
  name: "The farm",
  width: 3200,
  height: 1810,
  ground: art("ground"),
  walkable: {
    bounds: { x: 330, y: 360, w: 2620, h: 1340 },
    blocked: [
      // The pond and the bushes along its shore.
      { shape: "ellipse", cx: 430, cy: 1420, rx: 580, ry: 340 },
      { shape: "rect", x: 700, y: 1500, w: 600, h: 310 },
      // Trees and bushes that are painted into the ground.
      { shape: "rect", x: 2700, y: 150, w: 500, h: 420 },
      { shape: "rect", x: 2450, y: 1130, w: 750, h: 680 },
      { shape: "rect", x: 1680, y: 1600, w: 420, h: 210 },
    ],
  },
  objects: [
    { id: "cottage", name: "Cottage", image: art("cottage"), x: 1450, y: 660, w: 560, h: 503, footprint: { w: 500, h: 210 } },
    { id: "mailbox", name: "Mailbox", image: art("mailbox"), x: 1330, y: 1680, w: 100, h: 178, footprint: { w: 60, h: 30 } },
    { id: "garden", name: "Vegetable garden", image: art("garden"), x: 2260, y: 672, w: 520, h: 320, footprint: { w: 510, h: 290 }, unlockStars: 2 },
    {
      id: "coop",
      name: "Chicken coop",
      image: art("coop"),
      x: 850,
      y: 800,
      w: 430,
      h: 405,
      footprint: { w: 420, h: 300 },
      unlockStars: 4,
      // The open straw in front of the house, clear of the ramp, the crate and the fence posts.
      residents: {
        kind: "hens",
        count: 2,
        area: [
          { x: -112, y: -147 },
          { x: -59, y: -139 },
          { x: -28, y: -122 },
          { x: 68, y: -116 },
          { x: 113, y: -150 },
          { x: 153, y: -150 },
          { x: 136, y: -116 },
          { x: 85, y: -94 },
          { x: 1, y: -88 },
          { x: -84, y: -100 },
          { x: -118, y: -122 },
        ],
      },
    },
    // Stands behind the coop, in front of the forest's own trees.
    { id: "orchard", name: "Orchard", image: art("orchard"), x: 600, y: 610, w: 760, h: 451, footprint: { w: 620, h: 90 }, unlockStars: 6 },
  ],
  // Each spot is the top of a rock or a lily pad in the ground art, picked by hand, so every frog
  // sits on something. Ordered so the first frogs are far apart, with the tenth (the king) on a lily
  // pad and the twenty-fifth (the banjo player) on the big rock by the shore. Spots under the pier are left out.
  frogSpots: [
    { x: 415, y: 1311 },
    { x: 558, y: 1176 },
    { x: 616, y: 1681 },
    { x: 40, y: 1227 },
    { x: 690, y: 1221 },
    { x: 271, y: 1114 },
    { x: 374, y: 1697 },
    { x: 509, y: 1155 },
    { x: 870, y: 1570 },
    { x: 530, y: 1529 },
    { x: 263, y: 1357 },
    { x: 722, y: 1558 },
    { x: 160, y: 1287 },
    { x: 283, y: 1254 },
    { x: 624, y: 1558 },
    { x: 460, y: 1677 },
    { x: 936, y: 1512 },
    { x: 698, y: 1660 },
    { x: 431, y: 1126 },
    { x: 788, y: 1619 },
    { x: 616, y: 1209 },
    { x: 911, y: 1414 },
    { x: 534, y: 1689 },
    { x: 341, y: 1126 },
    { x: 985, y: 1426 },
  ],
  mailbox: { x: 1330, y: 1502 },
  exits: [
    { id: "east", x: 3110, y: 640 },
    { id: "south", x: 1500, y: 1740 },
  ],
  eventsCorner: "bottom-right",
};

export interface Sprite {
  image: string;
  /** Drawn size in map units. */
  w: number;
  h: number;
}

/** The animals' pictures. Hens and carp face right in theirs. */
export interface SceneArt {
  /** Frog pictures, in the order frogs arrive. Milestone frogs get their own picture. */
  frogs: { regular: string[]; king: string; banjo: string; /** Drawn widths in map units, for scenes whose finds are smaller than frogs. */ width?: number; specialWidth?: number; /** Finds that lie flat on the ground, so everyone walks over them: drawn under the people, not by depth. */ flat?: boolean };
  hens: Record<"stand" | "walkA" | "walkB" | "peckA" | "peckB" | "sit", Sprite>;
  carp: Sprite[];
}

// Hen pictures are drawn at a fixed fraction of their pixel size, so the poses keep their relative sizes.
const hen = (name: string, w: number, h: number): Sprite => ({ image: art(`hens/${name}`), w: w * 0.6, h: h * 0.6 });

export const farmArt: SceneArt = {
  frogs: {
    regular: Array.from({ length: 24 }, (_, i) => art(`frogs/frog-${String(i + 1).padStart(2, "0")}`)),
    king: art("frogs/frog-king"),
    banjo: art("frogs/frog-banjo"),
  },
  hens: {
    stand: hen("stand", 116, 140),
    walkA: hen("walk-a", 116, 138),
    walkB: hen("walk-b", 120, 138),
    peckA: hen("peck-a", 130, 120),
    peckB: hen("peck-b", 125, 124),
    sit: hen("sit", 121, 116),
  },
  // The carp come with the pier, which is not part of this farm.
  carp: [],
};

export interface CastMember {
  id: string;
  image: string;
  w: number;
  h: number;
  /** Walking speed in map units per second. */
  speed: number;
  /** A walking sheet. Without one, the single picture slides and hops along. */
  sheet?: CharacterSheet;
  /** Shown to assistive technology and on hover. */
  name?: string;
}
