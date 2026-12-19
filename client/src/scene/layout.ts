// Where the art of the home farm goes: worn paths, and the models that stand for the rules' obstacles. Pure data, no drawing.
import type { Point } from "../../../shared/state";
import { KITCHEN, OBSTACLES, TILE_SIZE, WELL, WORKBENCH } from "../../../shared/tuning";
import { entranceById, type EntranceId, PLOTS } from "../../../shared/world";

export interface Placement extends Point {
  /** Radians around the vertical. */
  readonly turn?: number;
  /** Size in meters along the model's own x, y and z, if the model is fitted to it. Otherwise `scale` times its own size. */
  readonly size?: readonly [number, number, number];
  readonly scale?: number;
  readonly y?: number;
}

/** A worn path through points, `width` meters across. `faint` ones are tracks that fade into the grass. */
export interface Path {
  readonly points: readonly Point[];
  readonly width: number;
  readonly faint?: boolean;
}

const out = (id: EntranceId, meters: number): Point => {
  const way = entranceById(id);
  const sign = way.side === "west" || way.side === "north" ? -1 : 1;
  return way.side === "west" || way.side === "east" ? { x: way.x + sign * meters, z: way.z } : { x: way.x, z: way.z + sign * meters };
};
const HAY = { x: 0, z: 3.5 } as const;
/** In front of the counter, where people stand to cook. */
const COOKS = { x: 8, z: KITCHEN.board.z + 1.25 } as const;

/** Every day's walks: between the plots, to the well, the kitchen, the workbench, and out through each way in. */
export const PATHS: readonly Path[] = [
  { points: [out("north", 0), { x: -4, z: -12.6 }, { x: -2.6, z: -10.6 }, { x: 0, z: -6 }, { x: 0, z: -3.4 }, HAY, { x: 0.6, z: 11 }, { x: 4, z: 14 }, out("south", 0)], width: 1.6 },
  { points: [{ x: 0, z: -6 }, { x: 4.6, z: -9.6 }, COOKS, { x: 12.4, z: -10.1 }, KITCHEN.crate, out("gate", 0)], width: 1.5 },
  { points: [{ x: -0.6, z: -6.2 }, { x: -6, z: -6.3 }, { x: WORKBENCH.x + 1.2, z: WORKBENCH.z + 1.15 }], width: 1.2 },
  { points: [out("west", 0), { x: -15.2, z: 3.7 }, { x: -9.4, z: 3.7 }, HAY, { x: 9.4, z: 3.5 }, { x: 12.6, z: 5.6 }, { x: 15.4, z: 6.8 }, out("east", 0)], width: 1.4 },
  { points: [out("southWest", 0), { x: -9.8, z: 12.2 }, { x: -9.6, z: 7 }, { x: -9.4, z: 3.5 }], width: 1.2 },
  { points: [{ x: -9.8, z: 12.2 }, { x: -2.4, z: 11.4 }, { x: 0.6, z: 11 }], width: 1.1 },
  // Tracks outside, where pests come in from the trees. The one to the barn is a real cart track.
  { points: [out("north", 0), out("north", 3.6), { x: -7.8, z: -22.6 }], width: 2.2 },
  { points: [out("south", 0), out("south", 6), { x: 6, z: 27 }], width: 1.2, faint: true },
  { points: [out("west", 0), out("west", 7.5)], width: 1.1, faint: true },
  { points: [out("southWest", 0), out("southWest", 7.5)], width: 1, faint: true },
  { points: [out("east", 0), out("east", 8)], width: 1.1, faint: true },
];

/** Trodden ground: under the kitchen and the workbench, around the well, the barn yard, and an apron around each plot. */
export const WORN_AREAS: readonly (Point & { readonly halfWidth: number; readonly halfDepth: number })[] = [
  { x: 9.3, z: -11, halfWidth: 4.4, halfDepth: 1.5 },
  { x: WORKBENCH.x, z: WORKBENCH.z + 0.4, halfWidth: 1.9, halfDepth: 1.3 },
  { x: WELL.x, z: WELL.z + 0.3, halfWidth: 1.6, halfDepth: 1.5 },
  { x: -7.4, z: -22.4, halfWidth: 2.4, halfDepth: 2.4 },
  ...PLOTS.map(({ x, z }) => ({ x, z, halfWidth: TILE_SIZE * 2 + 0.35, halfDepth: TILE_SIZE * 1.5 + 0.35 })),
];

function distanceToSegment({ x, z }: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const t = Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - from.x - dx * t, z - from.z - dz * t);
}

/** Meters from a point to the edge of the closest path or worn area. Below zero on it. */
export function distanceToPath(point: Point): number {
  const paths = PATHS.flatMap(({ points, width }) => points.slice(1).map((to, index) => distanceToSegment(point, points[index] ?? to, to) - width / 2));
  const areas = WORN_AREAS.map((area) => Math.max(Math.abs(point.x - area.x) - area.halfWidth, Math.abs(point.z - area.z) - area.halfDepth));
  return Math.min(...paths, ...areas);
}

/** On a plot's soil, or within `margin` meters of it. */
export function isOnField({ x, z }: Point, margin: number): boolean {
  return PLOTS.some((plot) => Math.abs(x - plot.x) < TILE_SIZE * 2 + margin && Math.abs(z - plot.z) < TILE_SIZE * 1.5 + margin);
}

type Kind = (typeof OBSTACLES)[number]["kind"];

/** A model standing for an obstacle of the rules, fitted to `size`. With `scale` (trees), it keeps its shape and `size` is its trunk and roots. */
export interface Solid extends Placement {
  readonly kind: Kind;
  readonly model: string;
  readonly size: readonly [number, number, number];
}

/** What the player sees where the rules put something solid. Sizes are the art's footprint: width (x), height, depth (z). */
export const SOLIDS: readonly Solid[] = [
  { kind: "well", model: "Well", x: WELL.x, z: WELL.z + 0.05, turn: 0, size: [1.75, 2.3, 1.7] },
  { kind: "oak", model: "CommonTree_2", x: -14, z: 9.8, turn: 0, scale: 1.55, size: [1.4, 6.4, 1.4] },
  { kind: "boulder", model: "Rock_Moss_4", x: 12.6, z: 3, turn: Math.PI / 2, size: [1.6, 1.5, 2.2] },
  { kind: "hay", model: "HayBales", x: 0, z: 3.5, turn: 0, size: [2.02, 1.66, 1.0] },
  { kind: "log", model: "WoodLog", x: -12.8, z: 2.4, turn: Math.PI / 2, size: [0.7, 0.72, 2.6] },
  { kind: "pond", model: "Pond", x: 12.6, z: 11.4, turn: 0, size: [3.2, 1.0, 2.4] },
];

/** Half the room a solid takes on the ground along x and z, after its turn. Only quarter turns are exact. */
export function footprintOf({ size, turn = 0 }: Pick<Solid, "size" | "turn">): { readonly halfWidth: number; readonly halfDepth: number } {
  const across = Math.abs(Math.round(Math.sin(turn))) === 1;
  return across ? { halfWidth: size[2] / 2, halfDepth: size[0] / 2 } : { halfWidth: size[0] / 2, halfDepth: size[2] / 2 };
}

/** The bell hangs from its post beside the well, over the well's own footprint. */
export const BELL: Placement = { x: WELL.x + 0.78, z: WELL.z - 0.62, turn: Math.PI };

/** The longest a fence section is drawn, in meters, so rails never look stretched. */
const LONGEST_SECTION = 3.4;

/** Fence sections covering each box of the rules' fence, end to end. Sections run along x, or along z when turned. */
export function fenceSections(boxes: readonly { readonly x: number; readonly z: number; readonly halfWidth: number; readonly halfDepth: number }[]): Placement[] {
  return boxes.flatMap((box) => {
    const isUpright = box.halfDepth > box.halfWidth;
    const length = 2 * (isUpright ? box.halfDepth : box.halfWidth);
    const count = Math.max(1, Math.ceil(length / LONGEST_SECTION));
    const each = length / count;
    return Array.from({ length: count }, (_, index): Placement => {
      const along = -length / 2 + each * (index + 0.5);
      return {
        x: box.x + (isUpright ? 0 : along),
        z: box.z + (isUpright ? along : 0),
        turn: isUpright ? Math.PI / 2 : 0,
        size: [each, 1.09, 0.16],
      };
    });
  });
}

/** A way in seen from inside: its middle, the fence's direction, and the way out. */
export function frameOf(id: EntranceId): { readonly middle: Point; readonly along: Point; readonly outward: Point } {
  const way = entranceById(id);
  const isUpright = way.side === "west" || way.side === "east";
  const sign = way.side === "west" || way.side === "north" ? -1 : 1;
  return { middle: way, along: isUpright ? { x: 0, z: 1 } : { x: 1, z: 0 }, outward: isUpright ? { x: sign, z: 0 } : { x: 0, z: sign } };
}

/** A point beside a way in: `along` meters along the fence from its middle, `outward` meters out of the farm. */
export function besideWay(id: EntranceId, along: number, outward: number): Point {
  const frame = frameOf(id);
  return { x: frame.middle.x + frame.along.x * along + frame.outward.x * outward, z: frame.middle.z + frame.along.z * along + frame.outward.z * outward };
}

/** Which side of each way in has its lantern, so the light falls on the gap and not on a building. */
const LANTERN_SIDE: Readonly<Record<EntranceId, 1 | -1>> = { west: -1, southWest: 1, south: -1, gate: -1, east: -1, north: 1 };
/** How far the lantern's arm reaches from its post, in meters (see tools/models/world.mjs). */
const LANTERN_ARM = 0.44;

/** A lantern on a post just outside the fence at every way in, its arm over the jamb, and one on the bell's post. */
export const LANTERNS: readonly (Placement & { readonly light: Point })[] = [
  ...(["west", "southWest", "south", "gate", "east", "north"] as const).map((id) => {
    const side = LANTERN_SIDE[id];
    const post = besideWay(id, side * (entranceById(id).width / 2 + 0.5), 0.35);
    const light = besideWay(id, side * (entranceById(id).width / 2 + 0.5 - LANTERN_ARM), 0.35);
    return { ...post, turn: Math.atan2(-(light.z - post.z), light.x - post.x), light };
  }),
  { x: BELL.x, z: BELL.z, turn: 0, light: { x: BELL.x + LANTERN_ARM, z: BELL.z } },
];

/** Height of a lantern's glass, in meters (see tools/models/world.mjs). */
const LANTERN_HEIGHT = 1.62;
/** Warm pools of light at night: a lantern at each way in and at the bell, the kitchen and the workbench. */
export const LAMPS = [
  ...LANTERNS.map(({ light }) => ({ ...light, y: LANTERN_HEIGHT, strength: 16, reach: 8 })),
  // In front of the counter, high enough not to dazzle whoever cooks there.
  { x: 8, y: 3.6, z: -9.6, strength: 48, reach: 10 },
  { x: WORKBENCH.x + 0.6, y: 3.2, z: WORKBENCH.z + 1.8, strength: 32, reach: 9 },
] as const;
