import { useEffect, useState } from "react";

/** A walking character drawn as a grid: one row per direction (toward us, away, to the right), one column per step. */
export interface CharacterSheet {
  image: string;
  /**
   * Same grid as the image. Red is how much of a pixel is hair, green how much
   * is skin, and blue how light that spot is compared with the base color, so
   * shading and soft edges survive a change of color.
   */
  mask: string;
  /** The hair and skin colors the sheet was drawn with. */
  drawn: Look;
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
  sheet: CharacterSheet;
}

const sheet = (id: string, hair: string, skin: string): CharacterSheet => ({
  image: `/scenes/farm/people/${id}.webp`,
  mask: `/scenes/farm/people/${id}-mask.png`,
  drawn: { hair, skin },
});

/** Every person drawn so far. The colors are the ones each sheet was painted with. */
export const PEOPLE: Person[] = [
  { id: "woman-wavy", name: "Woman, long wavy hair", child: false, sheet: sheet("woman-wavy", "#925632", "#fcc28a") },
  { id: "woman-bob", name: "Woman, bob", child: false, sheet: sheet("woman-bob", "#8d5d45", "#ffcfab") },
  { id: "woman-curly", name: "Woman, curly hair", child: false, sheet: sheet("woman-curly", "#875133", "#ffc99f") },
  { id: "man-short", name: "Man, short hair", child: false, sheet: sheet("man-short", "#936345", "#ffc999") },
  { id: "man-beard", name: "Man, beard", child: false, sheet: sheet("man-beard", "#935d39", "#ffc393") },
  { id: "man-curly", name: "Man, curly hair", child: false, sheet: sheet("man-curly", "#875133", "#ffc999") },
  { id: "girl-pigtails", name: "Girl, pigtails", child: true, sheet: sheet("girl-pigtails", "#9f633f", "#ffc9a5") },
  { id: "girl-long", name: "Girl, long hair", child: true, sheet: sheet("girl-long", "#8d573f", "#ffcfa5") },
  { id: "girl-puffs", name: "Girl, hair puffs", child: true, sheet: sheet("girl-puffs", "#995d3f", "#ffc99f") },
  { id: "boy-short", name: "Boy, spiky hair", child: true, sheet: sheet("boy-short", "#995d3f", "#ffc99f") },
  { id: "boy-curly", name: "Boy, curly hair", child: true, sheet: sheet("boy-curly", "#935d3f", "#ffc999") },
  { id: "boy-bowl", name: "Boy, bowl cut", child: true, sheet: sheet("boy-bowl", "#8d5739", "#ffcfa5") },
];

/** Drawn size in map units: every sheet fills its cell, so children are simply drawn smaller. */
export function personSize(person: Person): { w: number; h: number } {
  return person.child ? { w: 127, h: 150 } : { w: 158, h: 187 };
}

/** What the character test shows: a person and the colors chosen for them. */
export interface TestLook extends Look {
  person: string;
}

export const SKIN_TONES = ["#ffd6aa", "#ecb27e", "#c68656", "#8d5530", "#603a24"];
export const HAIR_COLORS = ["#282224", "#6e3e22", "#c48c3c", "#eccc78", "#b04628", "#aaaaaf"];
export const DEFAULT_LOOK: TestLook = { person: PEOPLE[0]!.id, skin: SKIN_TONES[0]!, hair: HAIR_COLORS[1]! };

/** The mask stores lightness divided by this, so spots lighter than the base color still fit. */
const MASK_RANGE = 1.6;
const LOOK_KEY = "kinvila.testLook";

export function readLook(): TestLook {
  try {
    const saved = JSON.parse(window.localStorage.getItem(LOOK_KEY) ?? "null") as Partial<TestLook> | null;
    if (saved && SKIN_TONES.includes(saved.skin ?? "") && HAIR_COLORS.includes(saved.hair ?? "")) {
      return { person: PEOPLE.some((p) => p.id === saved.person) ? saved.person! : PEOPLE[0]!.id, skin: saved.skin!, hair: saved.hair! };
    }
  } catch {
    // No storage: the default look is fine.
  }
  return DEFAULT_LOOK;
}

export function saveLook(look: TestLook): void {
  try {
    window.localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    // The look just will not be remembered.
  }
}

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

/** The sheet repainted for a look. Shows the sheet as drawn until the repaint is ready. */
export function useTintedSheet(sheet: CharacterSheet | undefined, look: Look): string | undefined {
  const [painted, setPainted] = useState<string | undefined>(sheet?.image);
  useEffect(() => {
    if (!sheet) return;
    let current = true;
    tint(sheet, look).then(
      (url) => {
        if (current) setPainted(url);
      },
      () => {
        if (current) setPainted(sheet.image);
      },
    );
    return () => {
      current = false;
    };
  }, [sheet, look.hair, look.skin]);
  return painted;
}
