import { orderFor } from "./economy";
import { EMPTY_REPORT, type Farm, newFarm, NO_CROPS, type Report, type Slug, type Tile } from "./state";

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
  readonly slugs: readonly Omit<Slug, "full">[];
  readonly slugsToCome: number;
  readonly nextSlugIn: number;
  readonly report: Pick<Report, "harvested" | "eaten" | "trampled">;
  readonly nextId: number;
  readonly random: number;
}

function fromV1({ seeds, carrots, ammo, report, slugs, version, ...kept }: FarmV1): Farm {
  const [order, random] = orderFor(kept.day, kept.random);
  return {
    ...newFarm(kept.random),
    ...kept,
    order,
    random,
    slugs: slugs.map((slug) => ({ ...slug, full: false })),
    seeds: { ...NO_CROPS, carrot: seeds },
    crops: { ...NO_CROPS, carrot: carrots },
    byproducts: { ...NO_CROPS, carrot: ammo },
    report: { ...EMPTY_REPORT, ...report },
  };
}

/** Brings a saved farm up to date. Throws on anything unknown, because guessing could destroy someone's farm. */
export function upgradeFarm(saved: unknown): Farm {
  const version = typeof saved === "object" && saved !== null && "version" in saved ? saved.version : undefined;
  if (version === 2) return saved as Farm;
  if (version === 1) return fromV1(saved as FarmV1);
  throw new Error(`Unknown save version ${String(version)}`);
}
