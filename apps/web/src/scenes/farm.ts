import type { SceneDef } from "@kinvila/core";
import type { CharacterSheet } from "../characters.ts";

const art = (name: string) => `/scenes/farm/${name}.webp`;

/**
 * The farm: the first scene. Everything here is data. Sizes and positions are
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
    { id: "garden", name: "Vegetable garden", image: art("garden"), x: 2260, y: 672, w: 520, h: 320, footprint: { w: 510, h: 290 }, unlockStars: 3 },
    {
      id: "coop",
      name: "Chicken coop",
      image: art("coop"),
      x: 850,
      y: 800,
      w: 430,
      h: 405,
      footprint: { w: 420, h: 300 },
      unlockStars: 7,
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
    { id: "orchard", name: "Orchard", image: art("orchard"), x: 600, y: 610, w: 760, h: 451, footprint: { w: 620, h: 90 }, unlockStars: 12 },
    { id: "greenhouse", name: "Greenhouse", image: art("greenhouse"), x: 2080, y: 1530, w: 400, h: 394, footprint: { w: 380, h: 210 }, unlockStars: 20 },
    { id: "campfire", name: "Campfire", image: art("campfire"), x: 1160, y: 1290, w: 400, h: 253, footprint: { w: 370, h: 190 }, unlockStars: 30 },
    // The pier is painted into the pond: its picture is the patch of ground that changes, so the
    // planks meet the bank. It replaces a cattail and nudges the lily pads, which moves three frogs.
    {
      id: "pier",
      name: "Pier",
      image: art("pier"),
      x: 526.79,
      y: 1698.81,
      w: 853.57,
      h: 595.24,
      flat: true,
      unlockStars: 45,
      movesFrogs: [
        { frog: 10, to: { x: 560, y: 1606 } },
        { frog: 12, to: { x: 791, y: 1534 } },
        { frog: 15, to: { x: 640, y: 1603 } },
      ],
    },
    {
      id: "beehive",
      name: "Beehives",
      image: art("beehive"),
      x: 2780,
      y: 1090,
      w: 270,
      h: 244,
      footprint: { w: 230, h: 90 },
      unlockStars: 60,
      residents: { kind: "bees", count: 6, center: { x: 0, y: -150 }, reach: { x: 150, y: 85 } },
    },
  ],
  // Open water, clear of the pier, the boat and the lily pads, where a carp can surface.
  fishSpots: [
    { x: 369, y: 1405 },
    { x: 452, y: 1268 },
    { x: 452, y: 1607 },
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
  fishWith: "pier",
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
  frogs: { regular: string[]; king: string; banjo: string };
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
  carp: [1, 2, 3, 4].map((i) => ({ image: art(`koi/koi-${i}`), w: 66, h: 62 })),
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
}

/** Stand-in characters until the family picks their own. They face right in their pictures. */
export const placeholderCast: CastMember[] = [
  // The first character with a real walk and a look the family can change: a test of the final style.
  {
    id: "woman",
    image: art("people/woman-wavy"),
    w: 158,
    h: 187,
    speed: 62,
    sheet: { image: art("people/woman-wavy"), mask: "/scenes/farm/people/woman-wavy-mask.png", drawn: { hair: "#925632", skin: "#fcc28a" } },
  },
  { id: "man", image: art("cast/man"), w: 99, h: 195, speed: 58 },
  { id: "girl", image: art("cast/girl"), w: 92, h: 125, speed: 70 },
  { id: "dog", image: art("cast/dog"), w: 71, h: 115, speed: 95 },
  { id: "rabbit", image: art("cast/rabbit"), w: 49, h: 75, speed: 80 },
];
