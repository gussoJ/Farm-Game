import { orderFor } from "../../shared/economy";
import { RARES } from "../../shared/looks";
import { leave } from "../../shared/rare";
import { pointsOf } from "../../shared/skills";
import type { DropKind, Farm, World } from "../../shared/state";
import { isTileOpen } from "../../shared/world";

/** Every pest that dies at night leaves one of these while none lies there, so nobody waits twenty nights to see it. Local testing only, through DEV_DROP and DEV_WEAR. */
export function sureDrop(world: World, kind: DropKind = "wobbler"): World {
  const died = world.events.find((event) => event.type === "killed");
  if (!died || !("x" in died) || world.farm.phase !== "night" || world.farm.finds.some((find) => find.kind === kind)) return world;
  return leave(world, kind, died);
}

/** A farm on which both seats have found these rare things to wear: their ids with commas between, or "all". Local testing only, through DEV_WEAR too. */
export function withFinds(farm: Farm, wanted: string): Farm {
  const found = RARES.filter((id) => wanted === "all" || wanted.split(",").includes(id));
  return { ...farm, found, second: { ...farm.second, found } };
}

/** A farm whose players start with the Pink Wobbler at these levels, 0 for none. Local testing only, through DEV_DROP too, and DEV_TOY for the first player alone. */
export function withToys(farm: Farm, first: number, second = first): Farm {
  return { ...farm, weapons: { ...farm.weapons, wobbler: first }, second: { ...farm.second, weapons: { ...farm.second.weapons, wobbler: second } } };
}

/** A farm whose book proves this many skill points: what its nights do not, three-star nights make up. Local testing only, through DEV_POINTS. */
export function withPoints(farm: Farm, points: number): Farm {
  const missing = Math.max(0, points - pointsOf(farm.book));
  return { ...farm, book: { ...farm.book, threeStarNights: farm.book.threeStarNights + missing } };
}

/** Up to three levels, one more every `every` days from `from`. */
const levelOn = (day: number, from: number, every: number): number => (day < from ? 0 : Math.min(3, 1 + Math.floor((day - from) / every)));

/** Crops an average pair has planted by the morning of `day`, as the balance runs found. */
const plantedBy = (day: number): number => (day <= 4 ? 6 + 4 * day : 14 + 2 * day);

/**
 * A new farm as a pair of average players would have it on the morning of `day`, for trying later nights by hand or with
 * e2e/play. Local testing only, through DEV_START_DAY.
 */
export function gearedFor(farm: Farm, day: number): Farm {
  if (day <= 1) return farm;
  const late = (from: number, amount: number) => (day >= from ? amount : 0);
  const isSown = (index: number) => index < plantedBy(day) && isTileOpen(index, farm.land);
  const weapons = { crossbow: levelOn(day, 2, 3), mortar: levelOn(day, 4, 3), blunderbuss: levelOn(day, 6, 3) };
  const byproducts = { ...farm.byproducts, carrot: 6 + 2 * day, tomato: late(4, 4 + day), pumpkin: late(6, 4 + day) };
  const bigCan = day >= 4 ? 1 : 0;
  const [order, random] = orderFor(day, farm.random, farm.land);
  return {
    ...farm,
    day,
    // Skill points are counted from these.
    book: { ...farm.book, nights: day - 1 },
    order,
    random,
    money: farm.money + 25 * day,
    weapons,
    byproducts,
    // Each of the pair has made and gathered their own.
    second: { ...farm.second, weapons, byproducts, bigCan },
    crops: { ...farm.crops, carrot: farm.crops.carrot + day, tomato: late(3, day), pumpkin: late(5, Math.floor(day / 2)) },
    seeds: { ...farm.seeds, carrot: farm.seeds.carrot + 4, tomato: late(2, 4), pumpkin: late(4, 2) },
    walls: late(3, 2 + day),
    tiles: farm.tiles.map((tile, index) => (tile.crop || !isSown(index) ? tile : { ...tile, crop: "carrot" as const, grown: 0, watered: false })),
    tech: { ...farm.tech, turret: day >= 8 ? 2 : day >= 5 ? 1 : 0, bigCan },
  };
}
