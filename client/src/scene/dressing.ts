// The farm's small scenes: what happens at the workbench, the well, the kitchen, the plots and along the fence.
// Every piece is low, flat or thin, and stands at an edge or a corner, never where people fight.
import { FENCE_LINE } from "../../../shared/world";
import { hash } from "../art/noise";
import type { Placement } from "./layout";

export interface Prop extends Placement {
  readonly model: string;
  /** The box it is stretched to fill, in meters: width along x, height, depth along z, before turning. */
  readonly size: readonly [number, number, number];
}

const prop = (model: string, x: number, z: number, size: Prop["size"], turn = 0, y = 0): Prop => ({ model, x, z, size, turn, y });

/** The small scenes, placed by hand. */
export const SCENES: readonly Prop[] = [
  // The workbench: wood is cut and stored here.
  prop("ChoppingBlock", -15.4, -7.6, [0.95, 0.98, 0.8], 0.4),
  prop("Planks", -12.8, -8.4, [1.7, 0.4, 0.9], 0.08),
  prop("Barrel", -10.7, -7.8, [0.62, 0.82, 0.62]),
  // The well: buckets and a trough for the water.
  prop("Trough", -5.7, -10.2, [1.6, 0.34, 0.54], Math.PI / 2),
  prop("Bucket", -4.9, -9.4, [0.32, 0.3, 0.32]),
  prop("Bucket", 2.1, -9.6, [0.3, 0.28, 0.3], 1),
  // The kitchen: what the farm grew, waiting, and the herbs for the pot.
  prop("VegCrate", 3.4, -12.7, [0.95, 0.55, 0.7], 0.2),
  prop("TomatoCrate", 4.4, -13.6, [0.95, 0.5, 0.7], -0.3),
  prop("Table", 12.7, -13.4, [1.4, 0.78, 0.66]),
  prop("Herbs", 12.4, -13.4, [0.46, 0.5, 0.46], 0, 0.78),
  prop("WaterBarrel", 14.6, -13.2, [0.64, 0.86, 0.64]),
  // The notice board, where the path from the well meets the kitchen (BOARD_AT in ui/board.ts).
  prop("Signpost", 2.9, -11, [0.9, 1.9, 0.6]),
  // The plots: tools left between jobs, and a scarecrow that really is one.
  prop("Wheelbarrow", -9.6, -3.4, [1.5, 0.62, 0.72], 2.6),
  prop("WateringCan", 9.4, -3.3, [0.44, 0.5, 0.5], 1.1),
  prop("Stakes", 9.6, 1.6, [0.7, 1.5, 0.7], 0.5),
  prop("Scarecrow", -12.2, 7.4,  [1.28, 1.96, 0.2], 0.25),
  // The rest of the farm.
  prop("Beehive", 16.9, -2.4, [0.62, 0.98, 0.62], -0.4),
  prop("Beehive", 16.9, -0.9, [0.62, 0.98, 0.62], 0.3),
  prop("ClothesLine", -14.2, -13.9, [3, 1.7, 0.1]),
  prop("Signpost", 1.6, 5.4, [0.9, 1.9, 0.6], 0.3),
];

/** Corners and stretches of fence that get bushes, tall grass and stones, in meters: a center and how far it spreads. */
const FENCE_PATCHES = [
  { x: 16.4, z: -14.2, reach: 2.2 },
  { x: -16.6, z: 13.9, reach: 2.4 },
  { x: 16.6, z: 14.1, reach: 1.6 },
  { x: -17.2, z: -9.4, reach: 1.8 },
  { x: -6.5, z: 14.4, reach: 2.2 },
  { x: 11, z: -14.6, reach: 1.3 },
] as const;

/** Patches of flowers, each one color, in meters: a center and its radius. */
const FLOWER_PATCHES = [
  { x: -12.4, z: 11.8, reach: 1.6 },
  { x: -15.6, z: 6.5, reach: 1.1 },
  { x: 14.6, z: 4.6, reach: 1.3 },
  { x: 10.8, z: -5.6, reach: 1 },
  { x: -10.2, z: -11.4, reach: 1.2 },
  { x: 9.8, z: 13.9, reach: 1.4 },
  { x: -3.6, z: 13.9, reach: 1 },
  { x: 16.9, z: -6.6, reach: 0.9 },
  { x: -17, z: -1.6, reach: 1 },
] as const;
/** How many flowers to a square meter in a patch. */
const FLOWERS_PER_METER = 6;

/** Points scattered in a disc, thicker in the middle, the same every time. */
function scatter(center: { readonly x: number; readonly z: number; readonly reach: number }, count: number, seed: number): Placement[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = hash(index, seed) * Math.PI * 2;
    const out = Math.sqrt(hash(seed, index + 0.5)) * center.reach;
    return { x: center.x + Math.cos(angle) * out, z: center.z + Math.sin(angle) * out * 0.8, turn: hash(index + 3, seed) * 6.28, scale: hash(index, seed + 7) };
  });
}

/** Flowers in patches of one color each, in the order of the flower colors. */
export function flowerPatches(colors: number): Placement[][] {
  const byColor: Placement[][] = Array.from({ length: colors }, () => []);
  FLOWER_PATCHES.forEach((patch, index) => {
    const count = Math.round(Math.PI * patch.reach * patch.reach * FLOWERS_PER_METER);
    byColor[index % colors]?.push(...scatter(patch, count, 40 + index).map((spot) => ({ ...spot, scale: 0.75 + (spot.scale ?? 0) * 0.45 })));
  });
  return byColor;
}

/** Bushes, tall grass and stones gathered at corners and stretches of the fence, never across a way in. */
export function fencePatches(): Readonly<Record<string, Placement[]>> {
  const inside = ({ x, z }: Placement) => Math.abs(x) < FENCE_LINE.east - 0.5 && Math.abs(z) < FENCE_LINE.south - 0.45;
  const pick = (patch: (typeof FENCE_PATCHES)[number], index: number) => scatter(patch, Math.round(patch.reach * 9), 70 + index).filter(inside);
  const all = FENCE_PATCHES.flatMap(pick);
  return {
    Bush_2: all.filter((_, index) => index % 6 === 0).map((spot) => ({ ...spot, scale: 0.55 + (spot.scale ?? 0) * 0.25 })),
    Grass: all.filter((_, index) => index % 6 !== 0 && index % 6 !== 3).map((spot) => ({ ...spot, scale: 0.9 + (spot.scale ?? 0) * 0.5 })),
    Rock_2: all.filter((_, index) => index % 6 === 3).map((spot) => ({ ...spot, scale: 0.4 + (spot.scale ?? 0) * 0.3 })),
  };
}
