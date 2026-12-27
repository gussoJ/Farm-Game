// Where the art of the farm and the land around it goes, for whatever land is owned: worn paths, the models that stand for the rules' obstacles, the fence and its lanterns. Pure data, no drawing.
import type { Box } from "../../../shared/movement";
import type { LandId, Point } from "../../../shared/state";
import { BARN as BARN_CORNER, KITCHEN, LAND, NOTICE_BOARD, type ObstacleKind, TILE_SIZE, WELL, WINDMILL, WORKBENCH } from "../../../shared/tuning";
import { entranceById, type EntranceId, entrancesFor, fenceFor, HOME_ONLY, LAND_IDS, landKey, type Owned, PLOTS } from "../../../shared/world";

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

export type Area = Point & { readonly halfWidth: number; readonly halfDepth: number };

/** Seconds the farm takes to change when land is bought: the old fence sinks, the new one rises, paths and plots come. */
export const BUYING_SECONDS = 1.6;
/** How far a change has come, from 0 to 1, eased so it starts and ends gently. */
export const eased = (share: number): number => {
  const t = Math.min(1, Math.max(0, share));
  return t * t * (3 - 2 * t);
};

const out = (id: EntranceId, meters: number): Point => {
  const way = entranceById(id);
  const sign = way.side === "west" || way.side === "north" ? -1 : 1;
  return way.side === "west" || way.side === "east" ? { x: way.x + sign * meters, z: way.z } : { x: way.x, z: way.z + sign * meters };
};
const HAY = { x: 0, z: 3.5 } as const;
/** In front of the counter, where people stand to cook. */
const COOKS = { x: 8, z: KITCHEN.board.z + 1.25 } as const;

/**
 * The barn stands beyond the north grounds with its front wall on their fence line, where nobody walks:
 * east of the track pests take to the north gate, west of the windmill.
 */
export const BARN = { x: 2.4, z: -28.7, halfWidth: 3.86, front: -24.71 } as const;
/** In front of the barn's doors, where the cart track ends. */
const BARN_DOOR = { x: BARN.x, z: BARN.front + 0.5 } as const;
/** Where the windmill leaves its compost: on the farm side of it. */
export const MILL_BIN = { x: WINDMILL.x, z: WINDMILL.z + 1.9 } as const;
/** Where people stand at the barn's counter. */
const BARN_COOKS = { x: (BARN_CORNER.board.x + BARN_CORNER.stove.x) / 2, z: BARN_CORNER.board.z + 1.3 } as const;

/** Every day's walks on the home farm: between the plots, to the well, the kitchen, the workbench, and to each way in. */
const HOME_PATHS: readonly Path[] = [
  { points: [out("north", 0), { x: -4, z: -12.6 }, { x: -2.6, z: -10.6 }, { x: 0, z: -6 }, { x: 0, z: -3.4 }, HAY, { x: 0.6, z: 11 }, { x: 4, z: 14 }, out("south", 0)], width: 1.6 },
  { points: [{ x: 0, z: -6 }, { x: 4.6, z: -9.6 }, COOKS, { x: 12.4, z: -10.1 }, KITCHEN.crate, out("gate", 0)], width: 1.5 },
  { points: [{ x: -0.6, z: -6.2 }, { x: -6, z: -6.3 }, { x: WORKBENCH.x + 1.2, z: WORKBENCH.z + 1.15 }], width: 1.2 },
  { points: [out("west", 0), { x: -15.2, z: 3.7 }, { x: -9.4, z: 3.7 }, HAY, { x: 9.4, z: 3.5 }, { x: 12.6, z: 5.6 }, { x: 15.4, z: 6.8 }, out("east", 0)], width: 1.4 },
  { points: [out("southWest", 0), { x: -9.8, z: 12.2 }, { x: -9.6, z: 7 }, { x: -9.4, z: 3.5 }], width: 1.2 },
  { points: [{ x: -9.8, z: 12.2 }, { x: -2.4, z: 11.4 }, { x: 0.6, z: 11 }], width: 1.1 },
  // The cart track from the north gate to the barn's doors, there whether the grounds are bought or not.
  { points: [out("north", 0), { x: -3.6, z: -18.6 }, { x: 0.6, z: -22.2 }, BARN_DOOR], width: 2.2 },
];

/** The lanes each piece of land gets when it is bought. They start where the home farm's paths reach its old fence. */
const LANES: Readonly<Record<LandId, readonly Path[]>> = {
  south: [
    { points: [out("south", 0), { x: 1.2, z: 17.4 }, { x: 0, z: 20.3 }, { x: 0.8, z: 23.2 }, out("paddockEast", 0)], width: 1.4 },
    { points: [out("southWest", 0), { x: -9.8, z: 20.3 }, out("paddockWest", 0)], width: 1.2 },
    { points: [{ x: -9.9, z: 23.4 }, { x: -4, z: 23.7 }, { x: 0.8, z: 23.2 }], width: 1.1 },
  ],
  // One lane down the field by the old fence, and one across to each way in, leaving meadow between the plots.
  east: [
    { points: [{ x: 19.7, z: -8 }, { x: 19.5, z: -2.8 }, { x: 19.6, z: 4.2 }, { x: 19.4, z: 11.2 }], width: 1.2 },
    { points: [out("east", 0), { x: 19.6, z: 6.2 }], width: 1.2 },
    { points: [{ x: 19.5, z: -2.8 }, { x: 26.4, z: -2.8 }, { x: 27.6, z: -0.8 }, out("plough", 0)], width: 1 },
    { points: [{ x: 19.4, z: 11.2 }, { x: 24.2, z: 11.5 }, out("fieldEast", 0)], width: 1 },
  ],
  west: [
    { points: [out("west", 0), { x: -20.2, z: 2.6 }, { x: -20.4, z: -2.2 }, { x: -23.6, z: -3.6 }, { x: -26.8, z: -4.9 }, out("woods", 0)], width: 1 },
    { points: [{ x: -20.2, z: 2.6 }, { x: -20.6, z: 4.6 }, { x: -24, z: 5.6 }, { x: -27, z: 7.3 }, out("woodsNorth", 0)], width: 1 },
    { points: [{ x: -20.5, z: -3 }, { x: -20.9, z: -7.6 }], width: 0.9 },
  ],
  north: [
    { points: [{ x: -3.7, z: -18.4 }, BARN_COOKS], width: 1.4 },
    { points: [out("barn", 0), { x: -10.5, z: -21.5 }, { x: -9.7, z: -18.9 }, BARN_COOKS], width: 1.1 },
    { points: [{ x: -3.4, z: -18.4 }, { x: 2.4, z: -17.9 }, MILL_BIN], width: 1.2 },
    { points: [MILL_BIN, { x: 10.6, z: -18.6 }, { x: 11.8, z: -21.4 }, out("mill", 0)], width: 1.1 },
  ],
};

/** Ways in with something better than a pest's track leading out of them: the van's road, and the cart track. */
const NO_TRACK: ReadonlySet<EntranceId> = new Set(["gate", "road", "north"]);

/** The paths of the farm with this land owned: the home farm's, each bought land's lanes, and a faint track out of every open way in. */
export function pathsFor(land: Owned = HOME_ONLY): readonly Path[] {
  const tracks = entrancesFor(land)
    .filter(({ id }) => !NO_TRACK.has(id))
    .map(({ id, x, z, spawn }): Path => ({ points: [out(id, 0), out(id, Math.hypot(spawn.x - x, spawn.z - z) + 0.5)], width: 1.1, faint: true }));
  return [...HOME_PATHS, ...LAND_IDS.flatMap((id) => (land[id] ? LANES[id] : [])), ...tracks];
}

const apron = ({ x, z }: Point): Area => ({ x, z, halfWidth: TILE_SIZE * 2 + 0.35, halfDepth: TILE_SIZE * 1.5 + 0.35 });

/** Trodden ground: under the kitchen and the workbench, around the well, at the barn's doors, and an apron around each plot that is farmed. */
export function wornFor(land: Owned = HOME_ONLY): readonly Area[] {
  return [
    { x: 9.3, z: -11, halfWidth: 4.4, halfDepth: 1.5 },
    { x: WORKBENCH.x, z: WORKBENCH.z + 0.4, halfWidth: 1.9, halfDepth: 1.3 },
    { x: WELL.x, z: WELL.z + 0.3, halfWidth: 1.6, halfDepth: 1.5 },
    { x: BARN_DOOR.x, z: BARN_DOOR.z - 0.2, halfWidth: 2.3, halfDepth: 0.9 },
    ...PLOTS.filter(({ zone }) => zone === "home" || land[zone]).map(apron),
    ...(land.north ? [{ ...BARN_COOKS, halfWidth: 2.4, halfDepth: 0.8 }, { ...MILL_BIN, halfWidth: 1, halfDepth: 0.8 }] : []),
  ];
}

function distanceToSegment({ x, z }: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const t = Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - from.x - dx * t, z - from.z - dz * t);
}

interface Trodden {
  readonly segments: readonly (readonly [Point, Point, number])[];
  readonly areas: readonly Area[];
}
const trodden = new Map<string, Trodden>();

/** The paths and worn areas of one combination of land, worked out once: plants ask about them thousands of times. */
function troddenFor(land: Owned): Trodden {
  const known = trodden.get(landKey(land));
  if (known) return known;
  const segments = pathsFor(land).flatMap(({ points, width }) => points.slice(1).map((to, index) => [points[index] ?? to, to, width / 2] as const));
  const made = { segments, areas: wornFor(land) };
  trodden.set(landKey(land), made);
  return made;
}

/** Meters from a point to the edge of the closest path or worn area with this land owned. Below zero on it. */
export function distanceToPath(point: Point, land: Owned = HOME_ONLY): number {
  const { segments, areas } = troddenFor(land);
  const paths = segments.map(([from, to, half]) => distanceToSegment(point, from, to) - half);
  return Math.min(...paths, ...areas.map((area) => Math.max(Math.abs(point.x - area.x) - area.halfWidth, Math.abs(point.z - area.z) - area.halfDepth)));
}

/** On a plot's soil, or within `margin` meters of it. Counts the plots of land not bought yet too. */
export function isOnField({ x, z }: Point, margin: number): boolean {
  return PLOTS.some((plot) => Math.abs(x - plot.x) < TILE_SIZE * 2 + margin && Math.abs(z - plot.z) < TILE_SIZE * 1.5 + margin);
}

/** A model standing for an obstacle of the rules, fitted to `size`. With `scale` (trees), it keeps its shape and `size` is what looks solid of it. */
export interface Solid extends Placement {
  readonly kind: ObstacleKind;
  readonly model: string;
  readonly size: readonly [number, number, number];
  /** Never drawn see-through. For something read from close in front, where the hole around the player would eat it. */
  readonly whole?: boolean;
}

/** What the player sees where the rules put something solid. Sizes are the art's footprint: width (x), height, depth (z). */
export const SOLIDS: readonly Solid[] = [
  { kind: "well", model: "Well", x: WELL.x, z: WELL.z + 0.05, turn: 0, size: [1.75, 2.3, 1.7] },
  { kind: "oak", model: "CommonTree_2", x: -14, z: 9.8, turn: 0, scale: 1.55, size: [1.4, 6.4, 1.4] },
  { kind: "boulder", model: "Rock_Moss_4", x: 12.6, z: 3, turn: Math.PI / 2, size: [1.6, 1.5, 2.2] },
  { kind: "hay", model: "HayBales", x: 0, z: 3.5, turn: 0, size: [2.02, 1.66, 1.0] },
  { kind: "log", model: "WoodLog", x: -12.8, z: 2.4, turn: Math.PI / 2, size: [0.7, 0.72, 2.6] },
  { kind: "pond", model: "Pond", x: 12.6, z: 11.4, turn: 0, size: [3.2, 1.0, 2.4] },
  // The notice board faces south, to the path from the well. Its roof reaches a little past its posts and planks.
  // It is open below the planks, so whoever stands behind it still shows.
  { kind: "noticeBoard", model: "NoticeBoard", x: NOTICE_BOARD.x, z: NOTICE_BOARD.z, turn: 0, scale: 1, size: [2.7, 2.13, 0.67], whole: true },
  // The cart's shafts and its lost wheel lie flat in the grass; its body is what stands in the way.
  { kind: "cart", model: "Cart", x: 13, z: 20.3, turn: 0, scale: 1.1, size: [2.3, 1.05, 1.44] },
  { kind: "stump", model: "TreeStump_Moss", x: -20.9, z: -9.05, turn: 0, scale: 0.9, size: [1.1, 0.56, 0.93] },
  { kind: "windmill", model: "MillTower", x: WINDMILL.x, z: WINDMILL.z, turn: 0, scale: 1, size: [2.32, 5.32, 2.32] },
];

/** Where the windmill's sails turn, in meters from the foot of its tower (see tools/models/land.mjs). */
export const MILL_AXLE = { x: 0.01, y: 4.44, z: 0.9 } as const;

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
export function fenceSections(boxes: readonly Box[]): Placement[] {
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

/** The rules' fence without the stretch the barn's front wall stands on. */
function besideBarn(boxes: readonly Box[]): readonly Box[] {
  const [west, east] = [BARN.x - BARN.halfWidth, BARN.x + BARN.halfWidth];
  return boxes.flatMap((box) => {
    const [from, to] = [box.x - box.halfWidth, box.x + box.halfWidth];
    if (Math.abs(box.z - BARN.front) > 0.5 || box.halfDepth > box.halfWidth || to <= west || from >= east) return [box];
    const piece = (start: number, end: number): Box[] => (end - start > 0.05 ? [{ ...box, x: (start + end) / 2, halfWidth: (end - start) / 2 }] : []);
    return [...piece(from, west), ...piece(east, to)];
  });
}

/** The fence as it is drawn with this land owned: over the rules' fence, except where the barn is the wall. */
export function fenceArt(land: Owned = HOME_ONLY): Placement[] {
  return fenceSections(besideBarn(fenceFor(land)));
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

/** What marks a way in moves out to the new fence when the land beyond is bought: the arch, the stile, the farm gate, the van's gate, the broken fence, the gap in the hedge. */
export function featuresFor(land: Owned = HOME_ONLY) {
  return {
    arch: land.north ? "barn" : "north",
    stile: land.south ? "paddockWest" : "southWest",
    gate: land.south ? "paddockEast" : "south",
    van: land.east ? "road" : "gate",
    broken: land.east ? "fieldEast" : "east",
    hedge: land.west ? ["woods", "woodsNorth"] : ["west"],
  } as const satisfies Readonly<Record<string, EntranceId | readonly EntranceId[]>>;
}

/** Which side of each way in has its lantern, so the light falls on the gap and toward what is worked at near it. */
const LANTERN_SIDE: Readonly<Record<EntranceId, 1 | -1>> = {
  ...{ west: -1, southWest: 1, south: -1, gate: -1, east: -1, north: 1 },
  ...{ paddockWest: 1, paddockEast: -1, road: -1, plough: 1, fieldEast: -1, woods: 1, woodsNorth: -1, barn: 1, mill: -1 },
};
/** How far the lantern's arm reaches from its post, in meters (see tools/models/world.mjs). */
const LANTERN_ARM = 0.44;

export type Lantern = Placement & { readonly light: Point };

/** A lantern on a post just outside the fence at every open way in, its arm over the jamb, and one on the bell's post. */
export function lanternsFor(land: Owned = HOME_ONLY): readonly Lantern[] {
  return [
    ...entrancesFor(land).map(({ id, width }) => {
      const beside = LANTERN_SIDE[id] * (width / 2 + 0.5);
      const post = besideWay(id, beside, 0.35);
      const light = besideWay(id, beside - LANTERN_SIDE[id] * LANTERN_ARM, 0.35);
      return { ...post, turn: Math.atan2(-(light.z - post.z), light.x - post.x), light };
    }),
    { x: BELL.x, z: BELL.z, turn: 0, light: { x: BELL.x + LANTERN_ARM, z: BELL.z } },
  ];
}

/** Height of a lantern's glass, in meters (see tools/models/world.mjs). */
const LANTERN_HEIGHT = 1.62;

export interface Lamp extends Point {
  readonly y: number;
  readonly strength: number;
  /** Meters its light reaches. */
  readonly reach: number;
}

/** Warm pools of light that are always lit at night: the kitchen and the workbench. */
export const WORK_LAMPS: readonly Lamp[] = [
  // In front of the counter, high enough not to dazzle whoever cooks there.
  { x: 8, y: 3.6, z: -9.6, strength: 48, reach: 10 },
  { x: WORKBENCH.x + 0.6, y: 3.2, z: WORKBENCH.z + 1.8, strength: 32, reach: 9 },
];
/** The lamp over the barn's counter, lit once the north grounds are bought. */
export const BARN_LAMP: Lamp = { x: BARN_COOKS.x, y: 3.4, z: BARN_COOKS.z + 0.4, strength: 40, reach: 9 };

/** The light of every lantern with this land owned. */
export function lanternLamps(land: Owned = HOME_ONLY): readonly Lamp[] {
  return lanternsFor(land).map(({ light }) => ({ ...light, y: LANTERN_HEIGHT, strength: 16, reach: 8 }));
}

/** Every warm pool of light with this land owned. */
export function lampsFor(land: Owned = HOME_ONLY): readonly Lamp[] {
  return [...lanternLamps(land), ...WORK_LAMPS, ...(land.north ? [BARN_LAMP] : [])];
}
/** The most lamps any land can have: nine ways in, the bell, the kitchen, the workbench and the barn. */
export const MOST_LAMPS = 13;

/** How far from where the rules have it a sign is drawn: against the fence, where nobody walks through it. */
const SIGN_OUT = 0.75;

/** A sign post at the fence of each piece of land that can still be bought. */
export function signsFor(land: Owned = HOME_ONLY): readonly (Placement & { readonly land: LandId })[] {
  return LAND_IDS.filter((id) => !land[id]).map((id) => {
    const { x, z } = LAND[id].sign;
    const isUpright = Math.abs(x) > Math.abs(z) * 1.2;
    return { land: id, x: x + (isUpright ? Math.sign(x) * SIGN_OUT : 0), z: z + (isUpright ? 0 : Math.sign(z) * SIGN_OUT), turn: isUpright ? -Math.sign(x) * 0.5 : 0 };
  });
}
