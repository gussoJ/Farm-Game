import { type Look, LOOKS } from "../../../shared/looks";
import type { Phase } from "../../../shared/state";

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
const SKINS: Readonly<Record<(typeof LOOKS.skins)[number]["id"], number>> = { fair: 0xffd8bd, peach: 0xf0b78c, tan: 0xd6955f, bronze: 0xb57443, brown: 0x8c5638, deep: 0x5e3b2c };
const INK = 0x3a2b2b;
/** The pupils of every pest. */
export const EYE_INK = INK;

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

/** A mirror holds the morning sky, paler than anything else on the farm. The same on the notice board's post and in the page it opens. */
export const GLASS = 0xcfe6e4;

/** The Pink Wobbler is in the one pink there is, the slugs' own, from its dark foot to the light along its back. */
function toyColor(material: string): number | undefined {
  if (material === "ToyPink") return SLUG_COLORS.body;
  if (material === "ToyDark") return SLUG_COLORS.saddle;
  return material === "ToyLight" ? SLUG_COLORS.foot : undefined;
}

/** A harvester pest's ears and tail are props beside its body, in the fur the body is painted with (tools/models/bodies.mjs). */
const FUR: Readonly<Record<string, number>> = { Fur: 0x9c8672, FurPink: 0xf09aa0 };

export function propColor(model: string, material: string): number {
  if (model === "Grass_Short") return TUFT;
  const toy = toyColor(material) ?? FUR[material];
  if (toy !== undefined) return toy;
  if (material === "Glass") return GLASS;
  const color = PROP_COLORS[material];
  if (!color) throw new Error(`No palette color chosen for material ${material}`);
  return PALETTE[color];
}

type Clothes = (typeof LOOKS.topColors)[number]["id"];
type Hair = (typeof LOOKS.hairs)[number]["id"];

/** Every color a player can choose for clothes and hair, by its name in the lists. */
const DYES: Readonly<Record<Clothes | Hair, number>> = { ...PALETTE, ink: INK };
/** The same with the skins, for the swatches at the mirror. */
export const LOOK_COLORS: typeof DYES & typeof SKINS = { ...DYES, ...SKINS };

/** The straw hat and its band go with the top, so hat and shirt read as one farmer from above. */
const HATS: Readonly<Record<Clothes, readonly [hat: PaletteColor, band: PaletteColor]>> = {
  carrot: ["gold", "red"],
  red: ["gold", "red"],
  gold: ["cream", "carrot"],
  leaf: ["gold", "pine"],
  pine: ["gold", "leaf"],
  blue: ["cream", "blue"],
  slate: ["cream", "slate"],
  cream: ["gold", "blue"],
  wood: ["cream", "wood"],
  mud: ["gold", "mud"],
};

/**
 * The color of one piece of a farmer. The files name each piece by what decides its color: a choice of the look (Skin, Hair, Top,
 * Trousers), the straw hat that goes with the top (Hat, Band), near-black (Ink), or a color of the palette that never changes.
 */
export function farmerColor(piece: string, [, , , , skin, hair, topColor, trousersColor]: Look): number {
  const top = LOOKS.topColors[topColor]?.id ?? "carrot";
  const chosen: Readonly<Record<string, number>> = {
    Skin: SKINS[LOOKS.skins[skin]?.id ?? "peach"],
    Hair: DYES[LOOKS.hairs[hair]?.id ?? "ink"],
    Top: DYES[top],
    Trousers: DYES[LOOKS.trousersColors[trousersColor]?.id ?? "slate"],
    Hat: PALETTE[HATS[top][0]],
    Band: PALETTE[HATS[top][1]],
    Ink: INK,
  };
  // A pest that sits on somebody keeps its own colors, written as on a web page, and a rubber toy has the Pink Wobbler's.
  const color = piece.startsWith("#") ? Number.parseInt(piece.slice(1), 16) : (chosen[piece] ?? toyColor(piece) ?? (PALETTE as Readonly<Record<string, number>>)[piece]);
  if (color === undefined) throw new Error(`No color chosen for a farmer's ${piece}`);
  return color;
}

/** Nothing else on the farm is pink, so a slug stands out on grass, soil and in the dark. */
export const SLUG_COLOR = 0xf0788c;
/** Painted on by tools/models/convert.mjs, like the crow's. */
export const SLUG_COLORS = { body: SLUG_COLOR, saddle: 0xc44a68, foot: 0xffb8ac, eye: PALETTE.cream, pupil: INK } as const;
/** The sick yellow-green of a bloated slug's skin, which multiplies the painted one and may be above 1, and of what it is full of. */
export const BLOATED_COLORS = { skin: [0.4, 2.7, 0.4], goo: 0xa8e03a } as const;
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
