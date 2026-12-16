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
  type Pot,
  type Report,
  type Slug,
  type Tile,
} from "./state";
import { START_MONEY } from "./tuning";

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
  readonly slugs: readonly Omit<Slug, "full" | "slowed">[];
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
  readonly slugs: readonly Omit<Slug, "slowed">[];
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
function fromV2({ slugs, ...kept }: FarmV2): Farm {
  return { ...newFarm(kept.random), ...kept, version: 3, slugs: slugs.map((slug) => ({ ...slug, slowed: 0 })) };
}

/** Brings a saved farm up to date, one version at a time. Throws on anything unknown, because guessing could destroy someone's farm. */
export function upgradeFarm(saved: unknown): Farm {
  const version = typeof saved === "object" && saved !== null && "version" in saved ? saved.version : undefined;
  if (version === 3) return saved as Farm;
  if (version === 2) return fromV2(saved as FarmV2);
  if (version === 1) return fromV2(fromV1(saved as FarmV1));
  throw new Error(`Unknown save version ${String(version)}`);
}
