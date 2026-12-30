import type { LOOKS } from "../../../shared/looks";
import type { Phase, Slot } from "../../../shared/state";

/** The game's twelve colors. Everything on screen uses these, so every pack looks like one game. */
export const PALETTE = {
  grass: 0x93bf55,
  leaf: 0x5f9e3e,
  pine: 0x3c7548,
  soil: 0xa9713f,
  mud: 0x6b4531,
  wood: 0x8a5733,
  cream: 0xfff0d2,
  red: 0xc9472f,
  carrot: 0xf28a2b,
  gold: 0xf3c052,
  blue: 0x3f78b0,
  slate: 0x59607a,
} as const;

type PaletteColor = keyof typeof PALETTE;

/** Skin and near-black details are the only colors outside the twelve. */
const SKIN = 0xf0b78c;
const INK = 0x3a2b2b;

type LookRow = "skins" | "hairs" | "topColors" | "trousersColors";
/** What each color row of LOOKS is painted with, by its id: the palette, the ink, and five skins beside the farmers' own. */
export const LOOK_COLORS: Readonly<Record<(typeof LOOKS)[LookRow][number]["id"], number>> = {
  ...PALETTE,
  ink: INK,
  ...{ fair: 0xf9d5b3, peach: SKIN, tan: 0xd9995f, bronze: 0xb87445, brown: 0x8b5031, deep: 0x5c3524 },
};

/** Which palette color each material in the Quaternius files becomes. */
const PROP_COLORS: Readonly<Record<string, PaletteColor>> = {
  Green: "leaf",
  DarkGreen: "pine",
  DarkGreen2: "pine",
  LightOrange: "carrot",
  Orange: "carrot",
  Red: "red",
  DarkRed: "red",
  LightRed: "red",
  White: "cream",
  RoofBlack: "slate",
  Black: "slate",
  Grey: "slate",
  DarkGrey: "slate",
  Rock: "slate",
  Brown: "wood",
  Wood: "wood",
  LightWood: "soil",
  DarkWood: "mud",
  Berry: "red",
  Cyan: "blue",
  Yellow: "gold",
  Mushroom_Top: "red",
  Mushroom_Bottom: "cream",
  Mushroom1: "cream",
  LightBrown: "soil",
  DarkBrown: "mud",
  Pink: "cream",
  Cream: "cream",
  Gold: "gold",
  Hay: "gold",
  Water: "blue",
  Blue: "blue",
  Mud: "mud",
  Leaves: "leaf",
  DeepWater: "slate",
};

/** Between the ground and the leaves, so tufts look like part of the lawn. */
const TUFT = 0x7fb04c;

export function propColor(model: string, material: string): number {
  if (model === "Grass_Short") return TUFT;
  const color = PROP_COLORS[material];
  if (!color) throw new Error(`No palette color chosen for material ${material}`);
  return PALETTE[color];
}

/** Player one is the carrot farmer, player two the blueberry farmer. Seen from above, hat and shirt matter most. */
const OUTFITS: Readonly<Record<Slot, Readonly<Record<string, number>>>> = {
  0: { Brown: PALETTE.carrot, LightBlue: PALETTE.slate, Beige: PALETTE.gold, Red: PALETTE.red, Brown2: PALETTE.mud },
  1: { Brown: PALETTE.blue, LightBlue: PALETTE.wood, Beige: PALETTE.cream, Red: PALETTE.blue, Brown2: PALETTE.mud },
};
const FARMER_COLORS: Readonly<Record<string, number>> = {
  Skin: SKIN,
  Eyebrows: INK,
  Eye: INK,
  Shooter_DarkBrown: PALETTE.wood,
  Shooter_Grey: PALETTE.gold,
  Shooter_Black: PALETTE.red,
};

export function farmerColor(material: string, slot: Slot): number {
  const color = OUTFITS[slot][material] ?? FARMER_COLORS[material];
  if (color === undefined) throw new Error(`No outfit color chosen for material ${material}`);
  return color;
}

/** Nothing else on the farm is pink, so a slug stands out on grass, soil and in the dark. */
export const SLUG_COLOR = 0xf0788c;
/** Painted on by tools/models/convert.mjs, like the crow's. */
export const SLUG_COLORS = { body: SLUG_COLOR, saddle: 0xc44a68, foot: 0xffb8ac, eye: PALETTE.cream, pupil: INK } as const;
/** How far the slug model is pulled wide, tall and long. */
export const SLUG_SHAPE = [0.42, 0.34, 0.72] as const;

/** Dark plum, with lighter wings so each beat shows against the dark. Painted on by tools/models/convert.mjs. */
export const CROW_COLORS = {
  body: 0x4d3d4c,
  feathers: PALETTE.slate,
  eyes: PALETTE.cream,
  pupils: INK,
  beak: PALETTE.carrot,
} as const;

export interface Mood {
  /** Background and fog. */
  readonly sky: number;
  readonly sun: number;
  readonly sunStrength: number;
  readonly fill: number;
  readonly fillStrength: number;
  /** Light from the ground up. */
  readonly bounce: number;
  /** How bright lanterns and windows are, from 0 to 1. */
  readonly lamps: number;
}

/** Light for each phase. The scene blends between them. */
export const MOODS: Readonly<Record<Phase, Mood>> = {
  morning: { sky: 0xf6dcc0, sun: 0xffd9a0, sunStrength: 2.5, fill: 0xdfe8f0, fillStrength: 1.1, bounce: 0x9a9a5c, lamps: 0 },
  day: { sky: 0xbfe2ea, sun: 0xffedc8, sunStrength: 2.7, fill: 0xd8ecf5, fillStrength: 1.15, bounce: 0x9a9a5c, lamps: 0 },
  // Warm sun, but a cool fill, so soil, paths and grass keep their own colors.
  dusk: { sky: 0xe8a07c, sun: 0xffc49a, sunStrength: 1.9, fill: 0xa9a6d6, fillStrength: 1.15, bounce: 0x6e6670, lamps: 0.8 },
  // Deep blue moonlight, clearly a night. Lanterns make warm pools.
  night: { sky: 0x0c1630, sun: 0x8aa6f5, sunStrength: 1.4, fill: 0x4a62b8, fillStrength: 1.4, bounce: 0x1c2550, lamps: 1 },
};
