import { type Book, NEW_BOOK, NEW_NIGHT } from "./book";
import { clearCovered } from "./cleared";
import { gone, ownedFirsts } from "./counting";
import { orderFor } from "./economy";
import { twistOf } from "./enemies";
import { endNight } from "./phases";
import { type RareId, RARES } from "./looks";
import { knownTree } from "./skills";
import {
  COLD_STOVES,
  type CropCounts,
  type DishCounts,
  EMPTY_REPORT,
  EMPTY_TILE,
  type Farm,
  newFarm,
  NO_NEW_TURRETS,
  NO_CROPS,
  NO_DISHES,
  NO_FINE,
  NO_OUTFIT,
  NO_SEEDS,
  type DefenseId,
  type Fine,
  type Kit,
  PHASE_16_START,
  PHASE_4_START,
  PHASE_8_START,
  type Pot,
  type Report,
  startTile,
  type Structure,
  type Tile,
} from "./state";
import { BUILD_CLEARANCE, START_MONEY, TILE_COUNT } from "./tuning";
import { isBuildableGround, squareAt, tileCenter } from "./world";

/** A tile as versions 1 to 4 saved it. */
interface TileV4 {
  readonly crop: Tile["crop"];
  readonly grown: number;
  readonly watered: boolean;
}

/** A slug as milestones 1 to 3 saved it. */
interface SlugV3 {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly hp: number;
  readonly eating: number;
  readonly full: boolean;
  readonly slowed: number;
}

/** What milestone 1 saved. Never change this: real farms on the server still look like it. */
interface FarmV1 {
  readonly version: 1;
  readonly day: number;
  readonly phase: Farm["phase"];
  readonly secondsLeft: number;
  readonly seeds: number;
  readonly carrots: number;
  readonly ammo: number;
  readonly tiles: readonly TileV4[];
  readonly slugs: readonly Omit<SlugV3, "full" | "slowed">[];
  readonly slugsToCome: number;
  readonly nextSlugIn: number;
  readonly report: Pick<Report, "harvested" | "eaten" | "trampled">;
  readonly nextId: number;
  readonly random: number;
}

/** What milestone 2 saved. Never change this either. */
interface FarmV2 {
  readonly version: 2;
  readonly day: number;
  readonly phase: Farm["phase"];
  readonly secondsLeft: number;
  readonly money: number;
  readonly raises: number;
  readonly streak: number;
  readonly seeds: CropCounts;
  readonly crops: CropCounts;
  readonly byproducts: CropCounts;
  readonly order: DishCounts;
  readonly crate: DishCounts;
  readonly stoves: readonly (Pot | null)[];
  readonly tiles: readonly TileV4[];
  readonly slugs: readonly Omit<SlugV3, "slowed">[];
  readonly slugsToCome: number;
  readonly nextSlugIn: number;
  readonly report: Report;
  readonly nextId: number;
  readonly random: number;
}

function fromV1({ seeds, carrots, ammo, report, slugs, ...kept }: FarmV1): FarmV2 {
  const [order, random] = orderFor(kept.day, kept.random);
  return {
    ...kept,
    version: 2,
    money: START_MONEY,
    raises: 0,
    streak: 0,
    order,
    crate: NO_DISHES,
    stoves: COLD_STOVES,
    random,
    slugs: slugs.map((slug) => ({ ...slug, full: false })),
    seeds: { ...NO_CROPS, carrot: seeds },
    crops: { ...NO_CROPS, carrot: carrots },
    byproducts: { ...NO_CROPS, carrot: ammo },
    report: { ...EMPTY_REPORT, ...report },
  };
}

/** Tech as versions 3 to 8 saved it: the four things sold before phase 17. */
type TechV8 = Readonly<Record<"bigCan" | "quickStove" | "sprinkler" | "turret", number>>;

/** What milestone 3 saved. Never change this either. */
interface FarmV3 extends Omit<FarmV2, "version" | "slugs"> {
  readonly version: 3;
  readonly weapons: Farm["weapons"];
  readonly tech: TechV8;
  readonly walls: number;
  readonly structures: readonly Structure[];
  readonly slugs: readonly SlugV3[];
  readonly crows: readonly unknown[];
  readonly crowsToCome: number;
  readonly nextCrowIn: number;
}

/** Adds the empty workshop. A night that was already going on stays without crows. */
function fromV2({ slugs, ...kept }: FarmV2): FarmV3 {
  return {
    ...kept,
    version: 3,
    slugs: slugs.map((slug) => ({ ...slug, slowed: 0 })),
    weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 },
    tech: { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0 },
    walls: 0,
    structures: [],
    crows: [],
    crowsToCome: 0,
    nextCrowIn: 0,
  };
}

/** Milestone 3's grid: 16 by 17 squares around a 6 by 4 field whose middle was 2 m south of the farm's. */
const OLD = { columns: 16, left: 5, back: 8, fieldColumns: 6, fieldRows: 4, fieldZ: 2, size: 1.4 } as const;

function oldSquareCenter(square: number): { readonly x: number; readonly z: number } {
  const column = (square % OLD.columns) - OLD.left;
  const row = Math.floor(square / OLD.columns) - OLD.back;
  return { x: (column - (OLD.fieldColumns - 1) / 2) * OLD.size, z: OLD.fieldZ + (row - (OLD.fieldRows - 1) / 2) * OLD.size };
}

/** Where something built in milestone 3 stands now. A sprinkler stays with the tile it watered. Null if it may not stand anywhere near. */
function resettled({ kind, square }: Structure): number | null {
  const column = (square % OLD.columns) - OLD.left;
  const row = Math.floor(square / OLD.columns) - OLD.back;
  const onField = column >= 0 && column < OLD.fieldColumns && row >= 0 && row < OLD.fieldRows;
  const spot = kind === "sprinkler" && onField ? tileCenter(row * OLD.fieldColumns + column) : oldSquareCenter(square);
  const moved = squareAt(spot);
  return moved !== null && isBuildableGround(moved, kind === "sprinkler", BUILD_CLEARANCE) ? moved : null;
}

/** Moves what was built onto the new grid. What no longer stands on allowed ground goes back into stock. */
function rebuild(structures: readonly Structure[], walls: number): Pick<Farm, "structures" | "walls"> {
  const kept = structures.reduce<readonly Structure[]>((placed, each) => {
    const square = resettled(each);
    const isFree = square !== null && !placed.some((other) => other.square === square);
    return isFree ? [...placed, { ...each, square }] : placed;
  }, []);
  const wallsBack = structures.filter(({ kind }) => kind === "wall").length - kept.filter(({ kind }) => kind === "wall").length;
  return { structures: kept, walls: walls + wallsBack };
}

/** Old tiles get the starting soil; their crops count as normal once they ripen. Tiles they did not have start fresh. */
function toTile(old: TileV4 | undefined, index = 0): Tile {
  return old ? { ...EMPTY_TILE, crop: old.crop, grown: old.grown, watered: old.watered } : startTile(index);
}

type OldCrop = "carrot" | "tomato" | "pumpkin";
type OldCounts = Readonly<Record<OldCrop, number>>;
type OldDishes = Readonly<Record<"soup" | "sauce" | "pie", number>>;
type Phase4Field = keyof typeof PHASE_4_START;

/**
 * What phase 3 saved: no mushrooms, three dishes, two stoves, 48 tiles, and nothing of phase 4.
 * Never change this, and when Farm changes again, write the old fields out here.
 */
interface FarmV5
  extends Omit<FarmV6, "version" | Phase4Field | "seeds" | "crops" | "byproducts" | "second" | "fine" | "order" | "crate" | "tiles"> {
  readonly version: 5;
  readonly seeds: Readonly<Record<OldCrop | DefenseId, number>>;
  readonly crops: OldCounts;
  readonly byproducts: OldCounts;
  readonly second: Omit<KitV7, "byproducts" | "outfit"> & { readonly byproducts: OldCounts };
  readonly fine: Readonly<Record<OldCrop, Fine>>;
  readonly order: OldDishes;
  readonly crate: OldDishes;
  readonly tiles: readonly Omit<Tile, "overgrown">[];
}

/** A seat's own things as versions 6 and 7 saved them. */
type KitV7 = Pick<Kit, "weapons" | "byproducts" | "bigCan" | "outfit">;

/** What phase 17 saved: everything but what phase 8 adds. Never change this, and when Farm changes again, write the old fields out here. */
type FarmV9 = Omit<Farm, "version" | keyof typeof PHASE_8_START> & { readonly version: 9 };

/** What phase 16 saved: no tech for the three kinds of turret phase 17 sells. Never change this either. */
type FarmV8 = Omit<FarmV9, "version" | "tech"> & { readonly version: 8; readonly tech: TechV8 };

/** What phases 5 and 21 saved: everything but what phase 16 adds. Never change this either. */
type FarmV7 = Omit<FarmV8, "version" | "second" | keyof typeof PHASE_16_START> & { readonly version: 7; readonly second: KitV7 };

/** What phase 4 saved: everything but the book. Never change this either. */
type FarmV6 = Omit<FarmV7, "version" | "book"> & { readonly version: 6 };

/**
 * Phase 16, the whole of it: version 8 is not live before the phase is, so whatever a later part of it saves starts here too.
 * A field of the farm goes into PHASE_16_START. One that each seat has for itself also goes into `second`, here.
 */
function fromV7(old: FarmV7): FarmV8 {
  const { weapons, second } = old;
  return { ...old, ...PHASE_16_START, version: 8, weapons: withNoToy(weapons), second: { ...second, weapons: withNoToy(second.weapons), found: PHASE_16_START.found } };
}

/**
 * Phase 17, the whole of it: version 9 is not live before the phase is, so whatever a later part of it saves starts here too.
 * Every turret, sprinkler and wall stays, and a turret keeps its make. A field the phase adds to the farm is given its empty value here.
 */
function fromV8(old: FarmV8): FarmV9 {
  return { ...old, version: 9, tech: { ...NO_NEW_TURRETS, ...old.tech } };
}

/**
 * Phase 8, the whole of it: version 10 is not live before the phase is, so whatever a later part of it saves starts here too.
 * A field of the farm goes into PHASE_8_START. One that each seat has for itself also goes into `second`, here, and into Kit,
 * `seatFarm` and `newFarm` in state.ts.
 */
function fromV9(old: FarmV9): Farm {
  return { ...old, ...PHASE_8_START, version: 10, second: { ...old.second, pocket: PHASE_8_START.pocket } };
}

/** Nobody has found the Pink Wobbler yet. */
const withNoToy = (weapons: Farm["weapons"]): Farm["weapons"] => ({ ...weapons, wobbler: 0 });

/** The farm without the ranks and knacks the game no longer knows. */
function withKnownSkills<Saved extends Pick<Farm, "skills">>(farm: Saved): Saved {
  const [first, second] = farm.skills;
  const known = [knownTree(first), knownTree(second)] as const;
  return known[0] === first && known[1] === second ? farm : { ...farm, skills: known };
}

const isRare = (id: string): boolean => RARES.some((rare) => rare === id);

/** The same list if the game knows every rare thing in it, else the list without the others: the mirror would count them, and the book would get a first for them. */
function knownFinds(found: readonly RareId[] | undefined): readonly RareId[] | undefined {
  return !found || found.every(isRare) ? found : found.filter(isRare);
}

/** The farm without the rare things the game no longer knows, in either seat. */
function withKnownFinds(farm: Farm): Farm {
  const [first, second] = [knownFinds(farm.found), knownFinds(farm.second.found)];
  return first === farm.found && second === farm.second.found ? farm : { ...farm, found: first, second: { ...farm.second, found: second } };
}

/** What a save proves: a night for every day before this one, and a first, dated today, for all the farm owns. Nothing else was counted. */
function provenBook(old: FarmV6): Book {
  const firsts = Object.fromEntries(ownedFirsts({ ...old, tech: { ...NO_NEW_TURRETS, ...old.tech } }).map((name) => [name, old.day]));
  // Every release emptied the report as the day began and added to its losses only at night, so at night they are that night's alone.
  const lost = gone(old);
  // A farm saved at night counts that night from the crops still standing and those already lost, and as the swarm it is.
  const night = old.phase === "night" ? { crops: old.tiles.filter((tile) => tile.crop).length + lost, lost, ...(twistOf(old) === "swarm" && { swarm: true as const }) } : {};
  return { ...NEW_BOOK, nights: old.day - 1, firsts, night: { ...NEW_NIGHT, ...night } };
}

/** The book of phase 5. Counting starts here. */
function fromV6(old: FarmV6): FarmV7 {
  return { ...old, version: 7, book: provenBook(old) };
}

/** Land, materials, blueprints, gear and the rest of phase 4 start empty; the new plots start as on a new farm. */
function fromV5(old: FarmV5): FarmV6 {
  return {
    ...old,
    ...PHASE_4_START,
    version: 6,
    seeds: { ...NO_SEEDS, ...old.seeds },
    crops: { ...NO_CROPS, ...old.crops },
    byproducts: { ...NO_CROPS, ...old.byproducts },
    second: { ...old.second, byproducts: { ...NO_CROPS, ...old.second.byproducts }, outfit: NO_OUTFIT },
    fine: { ...NO_FINE, ...old.fine },
    order: { ...NO_DISHES, ...old.order },
    crate: { ...NO_DISHES, ...old.crate },
    stoves: COLD_STOVES.map((cold, index) => old.stoves[index] ?? cold),
    tiles: Array.from({ length: TILE_COUNT }, (_, index) => {
      const tile = old.tiles[index];
      return tile ? { ...tile, overgrown: false } : startTile(index);
    }),
  };
}

/**
 * What phase 1 saved. Phase 3 added to it, so it is written as what phase 3 changed.
 * Never change this either, and when Farm changes again, write the old fields out here.
 */
interface FarmV4 extends Omit<FarmV5, "version" | "seeds" | "tiles" | Phase3Field> {
  readonly version: 4;
  readonly seeds: OldCounts;
  readonly tiles: readonly TileV4[];
}
type Phase3Field = "fine" | "compost" | "branches" | "crateBonus" | "thorns" | "finds" | "pickers" | "second";

const halve = (counts: OldCounts, round: (half: number) => number): CropCounts => ({
  ...NO_CROPS,
  carrot: round(counts.carrot / 2),
  tomato: round(counts.tomato / 2),
  pumpkin: round(counts.pumpkin / 2),
});

/** Weapons, ammunition and the can were the whole farm's. Both seats keep the weapons and the can; the ammunition is shared out, an odd one to the first seat. */
function shareKits(weapons: Partial<Farm["weapons"]>, byproducts: OldCounts, bigCan: number): Pick<Farm, "weapons" | "byproducts" | "second"> {
  const levels = { crossbow: 0, mortar: 0, blunderbuss: 0, ...weapons };
  return { weapons: levels, byproducts: halve(byproducts, Math.ceil), second: { weapons: levels, byproducts: halve(byproducts, Math.floor), bigCan, outfit: NO_OUTFIT } };
}

/** Soil, quality, compost and the rest of phase 3 start empty. Crops in store count as normal. */
function fromV4(old: FarmV4): FarmV5 {
  return {
    ...old,
    version: 5,
    seeds: { marigold: 0, thornbush: 0, puffball: 0, ...old.seeds },
    tiles: old.tiles.map((tile) => toTile(tile)),
    ...shareKits(old.weapons, old.byproducts, old.tech.bigCan),
    fine: { carrot: NO_FINE.carrot, tomato: NO_FINE.tomato, pumpkin: NO_FINE.pumpkin },
    compost: 0,
    branches: 0,
    crateBonus: 0,
    thorns: [],
    finds: [],
    pickers: [],
  };
}

/** The bigger world: four plots, things built moved onto the new grid, and a farm saved at night wakes up the next morning. */
function fromV3(old: FarmV3): FarmV6 {
  const { day, phase, secondsLeft, money, raises, streak, seeds, crops, byproducts, order, crate, stoves, weapons, tech, report } = old;
  const farm: Farm = {
    ...newFarm(old.random),
    ...{ day, phase, secondsLeft, money, raises, streak, seeds, crops, byproducts, order, crate, stoves, weapons, report },
    // The night it may wake up from is stepped by today's rules, which ask for today's tech.
    tech: { ...NO_NEW_TURRETS, ...tech },
    ...rebuild(old.structures, old.walls),
    ...shareKits(weapons, byproducts, tech.bigCan),
    seeds: { ...NO_SEEDS, ...seeds },
    crops: { ...NO_CROPS, ...crops },
    order: { ...NO_DISHES, ...order },
    crate: { ...NO_DISHES, ...crate },
    stoves: COLD_STOVES.map((cold, index) => stoves[index] ?? cold),
    tiles: Array.from({ length: TILE_COUNT }, (_, index) => toTile(old.tiles[index], index)),
    finds: [],
    nextId: old.nextId,
    random: old.random,
  };
  const woken = phase === "night" ? endNight({ farm, players: [], shots: [], events: [] }, 0).farm : farm;
  return { ...woken, version: 6 };
}

/** Phase 2 added to version 4 before it went live: the blunderbuss, patches, beetles, spitters and lobs. Phase 3 and 4 saves may lack them too. */
function withPhase2(farm: FarmV7): FarmV7 {
  const saved: Partial<Pick<Farm, "patches" | "beetles" | "spitters" | "lobs">> & { readonly weapons: Partial<Farm["weapons"]> } = farm;
  if (saved.weapons.blunderbuss !== undefined && saved.patches && saved.beetles && saved.spitters && saved.lobs) return farm;
  return {
    ...farm,
    weapons: { ...farm.weapons, blunderbuss: saved.weapons.blunderbuss ?? 0 },
    patches: saved.patches ?? [],
    beetles: saved.beetles ?? [],
    spitters: saved.spitters ?? [],
    lobs: saved.lobs ?? [],
  };
}

/** Brings a saved farm up to date, one version at a time. Throws on anything unknown, because guessing could destroy someone's farm. */
export function upgradeFarm(saved: unknown): Farm {
  // The notice board became solid after version 7 was first saved, so every farm is looked over, not only older ones.
  return clearCovered(upgraded(saved));
}

function upgraded(saved: unknown): Farm {
  const version = typeof saved === "object" && saved !== null && "version" in saved ? saved.version : undefined;
  if (version === 10) return withKnownFinds(withKnownSkills(saved as Farm));
  // Finds are looked through once the farm is of today, whichever version it came from.
  return withKnownFinds(fromV9(toV9(saved, version)));
}

function toV9(saved: unknown, version: unknown): FarmV9 {
  if (version === 9) return withKnownSkills(saved as FarmV9);
  return fromV8(version === 8 ? withKnownSkills(saved as FarmV8) : fromV7(withPhase2(toV7(saved, version))));
}

function toV7(saved: unknown, version: unknown): FarmV7 {
  if (version === 7) return saved as FarmV7;
  if (version === 6) return fromV6(saved as FarmV6);
  if (version === 5) return fromV6(fromV5(saved as FarmV5));
  if (version === 4) return fromV6(fromV5(fromV4(saved as FarmV4)));
  if (version === 3) return fromV6(fromV3(saved as FarmV3));
  if (version === 2) return fromV6(fromV3(fromV2(saved as FarmV2)));
  if (version === 1) return fromV6(fromV3(fromV2(fromV1(saved as FarmV1))));
  throw new Error(`Unknown save version ${String(version)}`);
}
