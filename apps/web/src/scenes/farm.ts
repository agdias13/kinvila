import type { SceneDef } from "@kinvila/core";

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
    { id: "garden", name: "Vegetable garden", image: art("garden"), x: 2260, y: 720, w: 520, h: 320, footprint: { w: 510, h: 290 }, unlockStars: 3 },
    { id: "coop", name: "Chicken coop", image: art("coop"), x: 790, y: 740, w: 430, h: 405, footprint: { w: 420, h: 300 }, unlockStars: 7 },
    { id: "orchard", name: "Orchard", image: art("orchard"), x: 640, y: 1050, w: 540, h: 320, footprint: { w: 440, h: 70 }, unlockStars: 12 },
    { id: "greenhouse", name: "Greenhouse", image: art("greenhouse"), x: 2080, y: 1530, w: 400, h: 394, footprint: { w: 380, h: 210 }, unlockStars: 20 },
    { id: "campfire", name: "Campfire", image: art("campfire"), x: 1160, y: 1290, w: 400, h: 253, footprint: { w: 370, h: 190 }, unlockStars: 30 },
    { id: "pier", name: "Pier", image: art("pier"), x: 700, y: 1500, w: 430, h: 251, flat: true, unlockStars: 45 },
    { id: "beehive", name: "Beehives", image: art("beehive"), x: 2780, y: 1090, w: 270, h: 244, footprint: { w: 230, h: 90 }, unlockStars: 60 },
  ],
  pond: { cx: 440, cy: 1410, rx: 420, ry: 240 },
  // Rocks, lily pads and open water, ordered so the first frogs sit far apart. The pier's spot is kept clear.
  frogSpots: [
    { x: 613, y: 1669 },
    { x: 21, y: 1280 },
    { x: 588, y: 1157 },
    { x: 931, y: 1382 },
    { x: 375, y: 1450 },
    { x: 310, y: 1155 },
    { x: 75, y: 1525 },
    { x: 753, y: 1205 },
    { x: 773, y: 1616 },
    { x: 520, y: 1530 },
    { x: 238, y: 1500 },
    { x: 143, y: 1202 },
    { x: 675, y: 1515 },
    { x: 885, y: 1533 },
    { x: 265, y: 1365 },
    { x: 365, y: 1280 },
    { x: 100, y: 1362 },
    { x: 402, y: 1146 },
    { x: 496, y: 1146 },
    { x: 165, y: 1290 },
    { x: 150, y: 1438 },
    { x: 312, y: 1550 },
    { x: 223, y: 1174 },
    { x: 675, y: 1177 },
    { x: 697, y: 1646 },
    { x: 450, y: 1562 },
    { x: 275, y: 1438 },
    { x: 75, y: 1238 },
  ],
  fishWith: "pier",
  mailbox: { x: 1330, y: 1502 },
  exits: [
    { id: "east", x: 3110, y: 640 },
    { id: "south", x: 1500, y: 1740 },
  ],
  eventsCorner: "bottom-right",
};

/** Frog pictures, in the order frogs arrive. Milestone frogs get their own picture. */
export const frogArt = {
  regular: Array.from({ length: 12 }, (_, i) => art(`frogs/frog-${String(i + 1).padStart(2, "0")}`)),
  king: art("frogs/frog-king"),
  banjo: art("frogs/frog-banjo"),
};

export interface CastMember {
  id: string;
  image: string;
  w: number;
  h: number;
  /** Walking speed in map units per second. */
  speed: number;
}

/** Stand-in characters until the family picks their own. They face right in their pictures. */
export const placeholderCast: CastMember[] = [
  { id: "woman", image: art("cast/woman"), w: 114, h: 185, speed: 62 },
  { id: "man", image: art("cast/man"), w: 99, h: 195, speed: 58 },
  { id: "girl", image: art("cast/girl"), w: 92, h: 125, speed: 70 },
  { id: "dog", image: art("cast/dog"), w: 71, h: 115, speed: 95 },
  { id: "rabbit", image: art("cast/rabbit"), w: 49, h: 75, speed: 80 },
];
