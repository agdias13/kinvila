import { useEffect, useState } from "react";
import type { Member } from "@kinvila/core";

/** A walking character drawn as a grid: one row per direction (toward us, away, to the right), one column per step. */
export interface CharacterSheet {
  image: string;
  /**
   * Same grid as the image. Red is how much of a pixel is hair, green how much
   * is skin, and blue how light that spot is compared with the base color, so
   * shading and soft edges survive a change of color.
   */
  mask?: string;
  /** The hair and skin colors the sheet was drawn with. Sheets without them, such as pets, cannot be repainted. */
  drawn?: Look;
  /** How far down the first picture the middle of the head is, so a round portrait can be centered on it. Each drawing holds its head at its own height. */
  headY?: number;
}

export interface Look {
  skin: string;
  hair: string;
}

/** A person the family can pick, before skin and hair colors are chosen. */
export interface Person {
  id: string;
  name: string;
  child: boolean;
  /** What the hair color paints: hair unless said otherwise. A bald man with a beard has only the beard; one without has nothing to paint. */
  hair?: "beard" | "none";
  sheet: CharacterSheet;
}

const sheet = (id: string, hair: string, skin: string, headY: number): CharacterSheet => ({
  image: `/scenes/farm/people/${id}.webp`,
  mask: `/scenes/farm/people/${id}-mask.png`,
  drawn: { hair, skin },
  headY,
});

/** Every person drawn so far. The colors are the ones each sheet was painted with. */
export const PEOPLE: Person[] = [
  { id: "woman-wavy", name: "Woman, long wavy hair", child: false, sheet: sheet("woman-wavy", "#925632", "#fcc28a", 77) },
  { id: "woman-bob", name: "Woman, bob", child: false, sheet: sheet("woman-bob", "#8d5d45", "#ffcfab", 69) },
  { id: "woman-curly", name: "Woman, curly hair", child: false, sheet: sheet("woman-curly", "#875133", "#ffc99f", 71) },
  { id: "man-short", name: "Man, short hair", child: false, sheet: sheet("man-short", "#936345", "#ffc999", 68) },
  { id: "man-beard", name: "Man, beard", child: false, sheet: sheet("man-beard", "#935d39", "#ffc393", 67) },
  { id: "man-curly", name: "Man, curly hair", child: false, sheet: sheet("man-curly", "#875133", "#ffc999", 66) },
  { id: "man-bald", name: "Man, bald", child: false, hair: "none", sheet: sheet("man-bald", "#6e3e22", "#ffc89b", 66) },
  { id: "man-bald-beard", name: "Man, bald with a beard", child: false, hair: "beard", sheet: sheet("man-bald-beard", "#7a4b2b", "#ffc293", 63) },
  { id: "girl-pigtails", name: "Girl, pigtails", child: true, sheet: sheet("girl-pigtails", "#9f633f", "#ffc9a5", 73) },
  { id: "girl-long", name: "Girl, long hair", child: true, sheet: sheet("girl-long", "#8d573f", "#ffcfa5", 73) },
  { id: "girl-puffs", name: "Girl, hair puffs", child: true, sheet: sheet("girl-puffs", "#995d3f", "#ffc99f", 60) },
  { id: "boy-short", name: "Boy, spiky hair", child: true, sheet: sheet("boy-short", "#995d3f", "#ffc99f", 63) },
  { id: "boy-curly", name: "Boy, curly hair", child: true, sheet: sheet("boy-curly", "#935d3f", "#ffc999", 65) },
  { id: "boy-bowl", name: "Boy, bowl cut", child: true, sheet: sheet("boy-bowl", "#8d5739", "#ffcfa5", 64) },
];

/** Drawn size in map units: every sheet fills its cell, so children are simply drawn smaller. */
export function personSize(person: Person): { w: number; h: number } {
  return person.child ? { w: 127, h: 150 } : { w: 158, h: 187 };
}

/** A pet the family can add. Pets only walk around; they have no tasks, energy or stars. */
export interface Pet {
  id: string;
  name: string;
  sheet: CharacterSheet;
  w: number;
  h: number;
}

export const PETS: Pet[] = [
  { id: "cat", name: "Cat", sheet: { image: "/scenes/farm/pets/cat.webp" }, w: 93, h: 110 },
  { id: "dog", name: "Dog", sheet: { image: "/scenes/farm/pets/dog.webp" }, w: 97, h: 114 },
  { id: "rabbit", name: "Rabbit", sheet: { image: "/scenes/farm/pets/rabbit.webp" }, w: 80, h: 95 },
];

export const SKIN_TONES = ["#ffd6aa", "#ecb27e", "#c68656", "#8d5530", "#603a24"];
export const HAIR_COLORS = ["#282224", "#6e3e22", "#c48c3c", "#eccc78", "#b04628", "#aaaaaf"];
export const DEFAULT_LOOK: Look = { skin: SKIN_TONES[0]!, hair: HAIR_COLORS[1]! };

/** How a family member is drawn: their sheet, size and pace. Unknown characters fall back to the first one. */
export function drawingOf(member: Pick<Member, "kind" | "character">): { sheet: CharacterSheet; w: number; h: number; speed: number } {
  if (member.kind === "pet") {
    const pet = PETS.find((p) => p.id === member.character) ?? PETS[0]!;
    return { sheet: pet.sheet, w: pet.w, h: pet.h, speed: 85 };
  }
  const person = PEOPLE.find((p) => p.id === member.character) ?? PEOPLE[0]!;
  return { sheet: person.sheet, ...personSize(person), speed: person.child ? 70 : 60 };
}

/** The mask stores lightness divided by this, so spots lighter than the base color still fit. */
const MASK_RANGE = 1.6;

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });
}

function channels(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Repaints a sheet's hair and skin and returns the result as a picture address. */
async function tint(sheet: CharacterSheet, look: Look): Promise<string> {
  if (!sheet.mask || !sheet.drawn) return sheet.image;
  const [image, mask] = await Promise.all([load(sheet.image), load(sheet.mask)]);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return sheet.image;
  context.drawImage(mask, 0, 0, canvas.width, canvas.height);
  const marks = context.getImageData(0, 0, canvas.width, canvas.height).data;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  const picture = context.getImageData(0, 0, canvas.width, canvas.height);
  const swaps = [
    { channel: 0, from: channels(sheet.drawn.hair), to: channels(look.hair) },
    { channel: 1, from: channels(sheet.drawn.skin), to: channels(look.skin) },
  ];
  for (let i = 0; i < marks.length; i += 4) {
    const light = (marks[i + 2]! / 255) * MASK_RANGE;
    for (const { channel, from, to } of swaps) {
      const share = marks[i + channel]! / 255;
      if (share === 0) continue;
      // Take out the drawn color's part of this pixel and put the new color's part in.
      for (let c = 0; c < 3; c++) {
        picture.data[i + c] = Math.max(0, Math.min(255, picture.data[i + c]! + share * light * (to[c]! - from[c]!)));
      }
    }
  }
  context.putImageData(picture, 0, 0);
  return canvas.toDataURL("image/png");
}

const painted = new Map<string, Promise<string>>();

/** A sheet repainted for a look, painted once and kept for the rest of the visit. */
export function paintedSheet(sheet: CharacterSheet, look: Look | undefined): Promise<string> {
  if (!look || !sheet.mask) return Promise.resolve(sheet.image);
  const key = `${sheet.image}|${look.hair}|${look.skin}`;
  let result = painted.get(key);
  if (!result) {
    result = tint(sheet, look).catch(() => sheet.image);
    painted.set(key, result);
  }
  return result;
}

/**
 * Sheets repainted for several looks at once, by the key each was asked under.
 * A sheet shows as drawn until its repaint is ready.
 */
export function usePaintedSheets(wanted: { key: string; sheet: CharacterSheet; look?: Look | undefined }[]): Record<string, string> {
  const [sheets, setSheets] = useState<Record<string, string>>({});
  const signature = wanted.map((w) => `${w.key}|${w.sheet.image}|${w.look?.hair}|${w.look?.skin}`).join(";");
  useEffect(() => {
    let current = true;
    void Promise.all(wanted.map(async (w) => [w.key, await paintedSheet(w.sheet, w.look)] as const)).then((entries) => {
      if (current) setSheets(Object.fromEntries(entries));
    });
    return () => {
      current = false;
    };
    // `signature` says everything about `wanted` that matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  return sheets;
}
