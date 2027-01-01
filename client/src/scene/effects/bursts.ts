import { Color } from "three";
import type { DishId } from "../../../../shared/state";
import { BLOATED_COLORS, CROW_COLORS, PALETTE, SLUG_COLOR } from "../../art/palette";
import type { Burst } from "./particles";

/** Bright enough to glow where bloom is on, but not so bright that every color turns white. */
const GLOW = 1.7;

const tint = (...hexes: readonly number[]) => hexes.map((hex) => new Color(hex));
const glow = (...hexes: readonly number[]) => tint(...hexes).map((color) => color.multiplyScalar(GLOW));
const between = (a: number, b: number, t: number) => new Color(a).lerp(new Color(b), t);

const WATER = [new Color(PALETTE.blue), between(PALETTE.blue, PALETTE.cream, 0.3)];
const LEAVES = tint(PALETTE.leaf, PALETTE.grass, PALETTE.pine);
const GOO = [new Color(SLUG_COLOR), between(SLUG_COLOR, PALETTE.cream, 0.35), between(SLUG_COLOR, PALETTE.red, 0.5)];
const FEATHERS = tint(CROW_COLORS.feathers, CROW_COLORS.body, CROW_COLORS.feathers);
const JUICE = [new Color(PALETTE.red), between(PALETTE.red, PALETTE.carrot, 0.35), between(PALETTE.red, PALETTE.mud, 0.35)];
const RIND = tint(PALETTE.carrot, PALETTE.gold, PALETTE.carrot, PALETTE.leaf);
const SHELL = tint(0x3a3350, 0x55507a, 0xf4c7a1);
const SPIT = [new Color(0x9ccc5a), between(0x9ccc5a, PALETTE.gold, 0.5), new Color(PALETTE.pine)];

const BLOAT = [new Color(BLOATED_COLORS.goo), between(BLOATED_COLORS.goo, PALETTE.cream, 0.4), between(BLOATED_COLORS.goo, PALETTE.pine, 0.5), new Color(SLUG_COLOR)];

/** Lit by the sun and the lamps, like everything else on the farm. */
export const SOLID = {
  dirt: { colors: tint(PALETTE.soil, PALETTE.mud, PALETTE.wood), count: 14, from: 0.22, out: 1.4, up: 2.7, size: 0.075, life: 0.6, gravity: 9, kind: "lump" },
  /** A mole breaking through the ground: clods high and wide. */
  heave: { colors: tint(PALETTE.soil, PALETTE.mud, PALETTE.wood, PALETTE.mud), count: 30, from: 0.45, out: 2.3, up: 4.6, size: 0.13, life: 0.85, gravity: 11, kind: "lump" },
  /** Off a mound on its way. */
  crumble: { colors: tint(PALETTE.soil, PALETTE.mud), count: 4, from: 0.6, out: 0.9, up: 1.9, size: 0.075, life: 0.5, gravity: 9, kind: "lump" },
  leaves: { colors: LEAVES, count: 8, from: 0.3, out: 1.5, up: 3, size: 0.11, life: 0.9, gravity: 4, kind: "leaf" },
  pour: { colors: WATER, count: 14, from: 0.1, out: 0.25, up: 0.2, size: 0.05, life: 0.5, gravity: 9, kind: "streak" },
  splash: { colors: WATER, count: 18, from: 0.25, out: 1.3, up: 2.4, size: 0.048, life: 0.55, gravity: 9, kind: "streak" },
  goo: { colors: GOO, count: 6, from: 0.15, out: 1.3, up: 2.2, size: 0.08, life: 0.45, gravity: 9, kind: "lump" },
  splat: { colors: GOO, count: 22, from: 0.35, out: 2.7, up: 3.8, size: 0.13, life: 0.75, gravity: 10, kind: "lump" },
  crumbs: { colors: [...tint(PALETTE.carrot), ...LEAVES], count: 3, from: 0.45, out: 0.9, up: 1.9, size: 0.06, life: 0.5, gravity: 9, kind: "lump" },
  chips: { colors: tint(PALETTE.red, PALETTE.cream), count: 8, from: 0.25, out: 1.8, up: 2.4, size: 0.07, life: 0.45, gravity: 9, kind: "lump" },
  coins: { colors: tint(PALETTE.gold), count: 10, from: 0.2, out: 1.4, up: 4.4, size: 0.11, life: 0.8, gravity: 9, kind: "leaf" },
  confetti: { colors: tint(PALETTE.gold, PALETTE.red, PALETTE.blue, PALETTE.grass, PALETTE.cream), count: 40, from: 0.4, out: 3, up: 6, size: 0.11, life: 1.6, gravity: 5, kind: "leaf" },
  feathers: { colors: FEATHERS, count: 5, from: 0.15, out: 1.6, up: 1.6, size: 0.12, life: 0.9, gravity: 2.4, kind: "leaf" },
  /** Off a harvester pest: tufts of gray fur. */
  fur: { colors: tint(0x9c8672, 0x6e5a4a, PALETTE.cream), count: 6, from: 0.15, out: 1.6, up: 2, size: 0.09, life: 0.6, gravity: 5, kind: "leaf" },
  molt: { colors: FEATHERS, count: 24, from: 0.3, out: 2.6, up: 2.8, size: 0.15, life: 1.3, gravity: 2.4, kind: "leaf" },
  juice: { colors: JUICE, count: 34, from: 0.3, out: 3.4, up: 4.2, size: 0.12, life: 0.7, gravity: 11, kind: "lump" },
  trail: { colors: JUICE, count: 1, from: 0.08, out: 0.15, up: 0.1, size: 0.07, life: 0.5, gravity: 9, kind: "lump" },
  /** A gold sack bursting. */
  hoard: { colors: tint(PALETTE.gold, PALETTE.gold, PALETTE.carrot), count: 34, from: 0.25, out: 2.6, up: 5.2, size: 0.13, life: 1.1, gravity: 10, kind: "leaf" },
  drips: { colors: JUICE, count: 7, from: 0.1, out: 0.8, up: 1.2, size: 0.06, life: 0.4, gravity: 9, kind: "lump" },
  chunks: { colors: RIND, count: 26, from: 0.5, out: 2.6, up: 4, size: 0.17, life: 0.95, gravity: 10, kind: "lump" },
  splinters: { colors: tint(PALETTE.wood, PALETTE.soil, PALETTE.mud), count: 12, from: 0.4, out: 2.4, up: 3.6, size: 0.1, life: 0.8, gravity: 9, kind: "streak" },
  rind: { colors: RIND, count: 3, from: 0.55, out: 1.1, up: 1.8, size: 0.08, life: 0.5, gravity: 9, kind: "lump" },
  straw: { colors: tint(PALETTE.gold, PALETTE.soil, PALETTE.wood), count: 5, from: 0.12, out: 1.3, up: 1.9, size: 0.06, life: 0.45, gravity: 8, kind: "leaf" },
  sawdust: { colors: tint(PALETTE.soil, PALETTE.gold), count: 18, from: 0.5, out: 1.6, up: 2.6, size: 0.06, life: 0.7, gravity: 7, kind: "leaf" },
  twang: { colors: LEAVES, count: 5, from: 0.06, out: 0.8, up: 0.9, size: 0.08, life: 0.4, gravity: 4, kind: "leaf" },
  mist: { colors: [between(PALETTE.blue, PALETTE.cream, 0.45), between(PALETTE.blue, PALETTE.cream, 0.7)], count: 2, from: 0.03, out: 0.35, up: 1.9, size: 0.04, life: 0.8, gravity: 7, kind: "streak" },
  /** Weeds pulled up: leaves, stalks and clods. */
  weeds: { colors: [...LEAVES, ...tint(PALETTE.soil, PALETTE.wood)], count: 3, from: 0.4, out: 1.8, up: 3, size: 0.1, life: 0.7, gravity: 8, kind: "leaf" },
  /** A whole tile cleared at once. */
  cleared: { colors: [...LEAVES, ...tint(PALETTE.soil, PALETTE.wood)], count: 22, from: 0.6, out: 2.6, up: 4, size: 0.12, life: 0.9, gravity: 8, kind: "leaf" },
  /** Glue spattering as something sticks in it. */
  glue: { colors: tint(PALETTE.gold, PALETTE.carrot), count: 8, from: 0.2, out: 1.2, up: 1.6, size: 0.08, life: 0.5, gravity: 9, kind: "lump" },
  /** Compost going onto a tile: dark crumbs and straw. */
  mulch: { colors: tint(PALETTE.mud, PALETTE.gold, PALETTE.wood, PALETTE.mud), count: 14, from: 0.35, out: 1.1, up: 2.2, size: 0.08, life: 0.6, gravity: 9, kind: "lump" },
  /** A thorn's tip breaking off in a slug. */
  prick: { colors: tint(PALETTE.cream, PALETTE.pine), count: 4, from: 0.1, out: 1.4, up: 2, size: 0.07, life: 0.45, gravity: 8, kind: "streak" },
  seeds: { colors: tint(PALETTE.gold, PALETTE.cream), count: 8, from: 0.15, out: 0.7, up: 1.8, size: 0.06, life: 0.5, gravity: 8, kind: "lump" },
  chipped: { colors: SHELL, count: 5, from: 0.2, out: 1.6, up: 2.4, size: 0.08, life: 0.5, gravity: 10, kind: "leaf" },
  shell: { colors: SHELL, count: 26, from: 0.5, out: 3, up: 4.2, size: 0.15, life: 0.9, gravity: 10, kind: "leaf" },
  spit: { colors: SPIT, count: 9, from: 0.15, out: 1.6, up: 2.4, size: 0.09, life: 0.5, gravity: 9, kind: "lump" },
  slimed: { colors: SPIT, count: 30, from: 0.35, out: 3.2, up: 3.6, size: 0.12, life: 0.75, gravity: 10, kind: "lump" },
  pulp: { colors: tint(PALETTE.carrot, PALETTE.gold, PALETTE.cream), count: 16, from: 0.3, out: 2.2, up: 3, size: 0.09, life: 0.6, gravity: 10, kind: "lump" },
  /** A bloated slug gone off: goo thrown as far as its ring. */
  gore: { colors: BLOAT, count: 46, from: 0.4, out: 3.4, up: 4.6, size: 0.17, life: 0.85, gravity: 11, kind: "lump" },
} as const satisfies Readonly<Record<string, Burst>>;

/** Soft clouds. */
export const PUFFS = {
  dust: { colors: [between(PALETTE.soil, PALETTE.cream, 0.18)], count: 6, from: 0.3, out: 1.3, up: 0.6, size: 0.2, life: 0.5, gravity: -0.4, kind: "puff" },
  burp: { colors: [between(PALETTE.grass, PALETTE.cream, 0.35)], count: 4, from: 0.1, out: 0.5, up: 1.2, size: 0.2, life: 0.8, gravity: -0.6, kind: "puff" },
  click: { colors: tint(PALETTE.slate), count: 3, from: 0.05, out: 0.4, up: 0.6, size: 0.1, life: 0.35, gravity: -0.6, kind: "puff" },
  scuff: { colors: [between(PALETTE.soil, PALETTE.cream, 0.4)], count: 7, from: 0.25, out: 1.5, up: 0.5, size: 0.19, life: 0.45, gravity: -0.3, kind: "puff" },
  thud: { colors: [between(PALETTE.soil, PALETTE.cream, 0.3)], count: 10, from: 0.6, out: 1.7, up: 0.5, size: 0.24, life: 0.55, gravity: -0.4, kind: "puff" },
  blast: { colors: tint(PALETTE.cream), count: 5, from: 0.08, out: 0.7, up: 0.7, size: 0.16, life: 0.4, gravity: -0.6, kind: "puff" },
  wet: { colors: [between(PALETTE.red, PALETTE.cream, 0.35)], count: 7, from: 0.5, out: 1.8, up: 0.9, size: 0.3, life: 0.5, gravity: -0.2, kind: "puff" },
  /** What curls out of a mortar after its shot: thin, pale and slow. */
  wisp: { colors: [between(PALETTE.slate, PALETTE.cream, 0.55), between(PALETTE.slate, PALETTE.cream, 0.8)], count: 1, from: 0.04, out: 0.3, up: 1.2, size: 0.17, life: 0.75, gravity: -0.8, kind: "puff" },
  steam: { colors: tint(PALETTE.cream), count: 6, from: 0.18, out: 0.5, up: 1.4, size: 0.2, life: 0.8, gravity: -0.6, kind: "puff" },
  seedSmoke: { colors: tint(PALETTE.cream, PALETTE.gold), count: 9, from: 0.1, out: 1.2, up: 0.5, size: 0.2, life: 0.45, gravity: -0.5, kind: "puff" },
  /** A heavy step under a mortar that no longer slows its farmer. */
  tread: { colors: [between(PALETTE.soil, PALETTE.cream, 0.4)], count: 4, from: 0.2, out: 1.1, up: 0.35, size: 0.16, life: 0.4, gravity: -0.3, kind: "puff" },
  shockwave: { colors: [between(PALETTE.soil, PALETTE.cream, 0.3)], count: 18, from: 0.4, out: 4.2, up: 0.3, size: 0.28, life: 0.5, gravity: -0.3, kind: "puff" },
  /** Off the compost heap, now and then: warm, slow and small. */
  heap: { colors: [between(PALETTE.cream, PALETTE.soil, 0.2)], count: 2, from: 0.3, out: 0.2, up: 0.7, size: 0.16, life: 1.3, gravity: -0.4, kind: "puff" },
  /** A puffball bursting: a wide cloud of pale spores, as wide as it reaches. */
  spores: { colors: [between(PALETTE.gold, PALETTE.cream, 0.55), between(PALETTE.grass, PALETTE.cream, 0.5)], count: 28, from: 0.5, out: 3.4, up: 1.1, size: 0.32, life: 1.1, gravity: -0.2, kind: "puff" },
  /** A marigold's smell, drifting at a slug. */
  scent: { colors: [between(PALETTE.carrot, PALETTE.cream, 0.55)], count: 2, from: 0.1, out: 0.15, up: 0.35, size: 0.1, life: 0.9, gravity: -0.3, kind: "puff" },
  /** The ring over a crop bursting: a small pale puff going outward. */
  pop: { colors: [new Color(PALETTE.cream), between(PALETTE.red, PALETTE.cream, 0.65)], count: 7, from: 0.3, out: 1.7, up: 0.4, size: 0.16, life: 0.4, gravity: -0.4, kind: "puff" },
  /** The gas out of a bloated slug. */
  gas: { colors: [between(BLOATED_COLORS.goo, PALETTE.cream, 0.35), between(BLOATED_COLORS.goo, PALETTE.pine, 0.3)], count: 15, from: 0.4, out: 3.3, up: 0.9, size: 0.36, life: 0.6, gravity: -0.3, kind: "puff" },
  smoke: { colors: [between(PALETTE.slate, PALETTE.mud, 0.5).multiplyScalar(0.55), new Color(PALETTE.slate).multiplyScalar(0.66), new Color(PALETTE.slate).multiplyScalar(0.42)], count: 22, from: 0.25, out: 0.9, up: 2.2, size: 0.3, life: 1.8, gravity: -0.9, kind: "puff" },
} as const satisfies Readonly<Record<string, Burst>>;

/** Gives off its own light. */
export const GLOWING = {
  sparks: { colors: glow(PALETTE.gold, PALETTE.carrot), count: 5, from: 0.05, out: 0.9, up: 0.7, size: 0.045, life: 0.2, gravity: 4, kind: "streak" },
  impact: { colors: glow(PALETTE.cream, PALETTE.gold), count: 7, from: 0.15, out: 2.8, up: 1.8, size: 0.045, life: 0.2, gravity: 4, kind: "streak" },
  bang: { colors: glow(PALETTE.gold, PALETTE.carrot, PALETTE.cream), count: 14, from: 0.25, out: 4.5, up: 3, size: 0.06, life: 0.32, gravity: 6, kind: "streak" },
  twinkle: { colors: glow(PALETTE.gold, PALETTE.cream), count: 6, from: 0.1, out: 0.9, up: 1.3, size: 0.045, life: 0.35, gravity: 2, kind: "streak" },
  ready: { colors: glow(PALETTE.gold, PALETTE.cream), count: 14, from: 0.25, out: 1.4, up: 3, size: 0.05, life: 0.6, gravity: 5, kind: "streak" },
  dodge: { colors: glow(PALETTE.cream, PALETTE.blue), count: 2, from: 0.25, out: 0.25, up: 0.4, size: 0.07, life: 0.22, gravity: 0, kind: "streak" },
  /** The same streaks in the gold of a doubled shot, behind a dodge that the shot paid for. */
  flow: { colors: glow(PALETTE.gold, PALETTE.carrot, PALETTE.gold), count: 3, from: 0.3, out: 0.25, up: 0.4, size: 0.1, life: 0.32, gravity: 0, kind: "streak" },
  /** Rising round someone just helped up, for as long as nothing can hurt them. */
  guarded: { colors: glow(PALETTE.cream, PALETTE.blue), count: 2, from: 0.75, out: 0.1, up: 1.9, size: 0.06, life: 0.55, gravity: 0, kind: "streak" },
  /** Off something lying on the farm, so it is seen from afar. */
  glint: { colors: glow(PALETTE.cream, PALETTE.gold), count: 4, from: 0.08, out: 0.5, up: 1.5, size: 0.075, life: 0.5, gravity: 1.5, kind: "streak" },
  /** Off a golden crop, now and then: a few slow motes that rise and fade. */
  goldDust: { colors: glow(PALETTE.gold, PALETTE.cream), count: 2, from: 0.25, out: 0.25, up: 0.9, size: 0.04, life: 0.7, gravity: -0.3, kind: "streak" },
  /** From one plant to a neighbor it likes, in an arc that lands after `life` seconds. */
  bond: { colors: glow(PALETTE.gold, PALETTE.grass, PALETTE.cream), count: 3, from: 0.04, out: 0.08, up: 1.5, size: 0.045, life: 1, gravity: 3, kind: "streak" },
  revived: { colors: glow(PALETTE.gold, PALETTE.grass, PALETTE.cream), count: 28, from: 0.7, out: 1.2, up: 4.6, size: 0.06, life: 0.8, gravity: 5, kind: "streak" },
  clink: { colors: glow(PALETTE.cream, PALETTE.cream, PALETTE.gold), count: 9, from: 0.05, out: 3.6, up: 2.6, size: 0.035, life: 0.16, gravity: 9, kind: "streak" },
  weak: { colors: glow(PALETTE.gold, PALETTE.gold, PALETTE.cream, PALETTE.carrot), count: 22, from: 0.2, out: 4, up: 3.4, size: 0.06, life: 0.38, gravity: 5, kind: "streak" },
  halo: { colors: glow(PALETTE.cream, PALETTE.blue, PALETTE.cream), count: 30, from: 0, out: 6.5, up: 0, size: 0.07, life: 0.26, gravity: 0, kind: "streak" },
  /** The same ring in red, when Last stand keeps someone on their feet. */
  // Hardly brighter than the palette's red: any more of it turns orange.
  stood: { colors: tint(PALETTE.red, PALETTE.red).map((color) => color.multiplyScalar(1.15)), count: 40, from: 0.1, out: 6, up: 0, size: 0.11, life: 0.4, gravity: 0, kind: "streak" },
  charged: { colors: glow(PALETTE.gold, PALETTE.cream), count: 1, from: 0.08, out: 0.3, up: 0.5, size: 0.05, life: 0.18, gravity: 0, kind: "streak" },
  /** One of the four arms of the cross that crossfire leaves on a pest. */
  cross: { colors: glow(PALETTE.cream, PALETTE.cream, PALETTE.blue), count: 4, from: 0.05, out: 0.7, up: 0.1, size: 0.19, life: 0.36, gravity: 0, kind: "streak" },
  /** The light a bloated slug was full of, out to the edge of its ring. */
  gleam: { colors: glow(BLOATED_COLORS.goo, PALETTE.cream), count: 26, from: 0.3, out: 6, up: 1, size: 0.08, life: 0.3, gravity: 0, kind: "streak" },
  stars: { colors: glow(PALETTE.gold, PALETTE.cream), count: 6, from: 0.4, out: 0.6, up: 1.2, size: 0.07, life: 0.6, gravity: 1, kind: "streak" },
} as const satisfies Readonly<Record<string, Burst>>;

const chopped = (...hexes: readonly number[]): Burst => ({
  ...SOLID.crumbs,
  colors: tint(...hexes),
  count: 4,
  from: 0.15,
  up: 2.6,
});

/** Bits that jump off the cutting board. */
export const CHOPPED: Readonly<Record<DishId, Burst>> = {
  soup: chopped(PALETTE.carrot, PALETTE.leaf),
  sauce: chopped(PALETTE.red, PALETTE.leaf),
  pie: chopped(PALETTE.carrot, PALETTE.gold),
  stew: chopped(PALETTE.carrot, PALETTE.red),
  skillet: chopped(PALETTE.gold, PALETTE.leaf),
  feast: chopped(PALETTE.gold, PALETTE.red),
};
