import { orderFor } from "./economy";
import {
  COLD_STOVES,
  type CropCounts,
  type DishCounts,
  EMPTY_REPORT,
  type Farm,
  newFarm,
  NO_CROPS,
  NO_DISHES,
  type Night,
  type Point,
  type Pot,
  type Report,
  type Slug,
  type Tile,
} from "./state";
import { FIRST_WAVE_SECONDS, START_MONEY } from "./tuning";

/** A slug as milestones 1 to 3 saved it. */
interface OldSlug extends Point {
  readonly id: number;
  readonly hp: number;
  readonly eating: number;
  readonly full: boolean;
}

/** An old slug, carrying on with what it was doing in the phase 1 acts. */
export function upgradeSlug({ id, x, z, hp, eating, full }: OldSlug): Slug {
  const act = full ? "leave" : eating > 0 ? "eat" : "crawl";
  return { id, x, z, hp, maxHp: hp, act, since: 0, angle: 0, temper: "greedy", likes: "carrot", meal: full ? 0 : eating, foe: null, full, slowed: 0 };
}

/** Old saves only counted who was still to come. They all come as one wave through the north way in. */
export function nightFromCounts(slugs: number, crows: number): Night | null {
  if (slugs + crows === 0) return null;
  const wave = { from: ["north" as const], slugs: Array.from({ length: slugs }, () => "greedy" as const), crows, after: 0 };
  return { kind: "swarm", waves: [wave], next: 0, countdown: FIRST_WAVE_SECONDS };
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
  readonly tiles: readonly Tile[];
  readonly slugs: readonly Omit<OldSlug, "full">[];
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
  readonly tiles: readonly Tile[];
  readonly slugs: readonly OldSlug[];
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

/** Adds the empty workshop. A night that was already going on stays without crows. */
function fromV2({ slugs, nextSlugIn: _nextSlugIn, ...kept }: FarmV2): Farm {
  const tonight = kept.phase === "night" ? nightFromCounts(kept.slugsToCome, 0) : null;
  return { ...newFarm(kept.random), ...kept, version: 3, slugs: slugs.map(upgradeSlug), slugsToCome: tonight ? kept.slugsToCome : 0, tonight };
}

/** Brings a saved farm up to date, one version at a time. Throws on anything unknown, because guessing could destroy someone's farm. */
export function upgradeFarm(saved: unknown): Farm {
  const version = typeof saved === "object" && saved !== null && "version" in saved ? saved.version : undefined;
  if (version === 3) return saved as Farm;
  if (version === 2) return fromV2(saved as FarmV2);
  if (version === 1) return fromV2(fromV1(saved as FarmV1));
  throw new Error(`Unknown save version ${String(version)}`);
}
