import { isWishMet, paySpecial, streakReward } from "./orders";
import { nextRandom } from "./random";
import type { CropId, DefenseId, DishCounts, DishId, Farm, SeedId, World } from "./state";

const NO_LAND: Farm["land"] = { south: false, east: false, west: false, north: false };
import {
  CROPS,
  DAY_SECONDS,
  DEFENSES,
  DAYS_PER_EXTRA_DISH,
  DISH_FROM_DAY,
  DISH_NEEDS_LAND,
  DISHES,
  MAX_ORDER,
  MAX_ORDER_WITH_LAND,
  MAX_SEEDS_PER_PURCHASE,
  PAY_FALL_SECONDS,
  PAY_FLOOR,
  RAISE_SHARE,
  STREAK_DAYS,
  TIP_SHARE,
  VAN_ARRIVES,
} from "./tuning";

export const DISH_IDS = Object.keys(DISHES) as readonly DishId[];

/** What it takes to know when the van comes. Without a report, it comes at its usual time. */
type VanClock = Pick<Farm, "phase" | "secondsLeft"> & { readonly report?: Pick<Farm["report"], "vanComes"> };

/** Seconds into the day when the van comes: early for an order that is already full, or at its usual time. */
export function vanArrives({ report }: Pick<VanClock, "report">): number {
  // Saves from before the early van have no vanComes at all.
  return report?.vanComes ?? VAN_ARRIVES;
}

/** Seconds until the van arrives. Negative once it is here. */
export function secondsUntilVan(secondsLeft: number, arrives = VAN_ARRIVES): number {
  return arrives - (DAY_SECONDS - secondsLeft);
}

export function vanIsHere(farm: VanClock): boolean {
  return farm.phase === "day" && secondsUntilVan(farm.secondsLeft, vanArrives(farm)) <= 0;
}

/** The share of the price the van pays right now. */
export function payRate(secondsLeft: number, arrives = VAN_ARRIVES): number {
  const late = Math.max(0, -secondsUntilVan(secondsLeft, arrives));
  return Math.max(PAY_FLOOR, 1 - ((1 - PAY_FLOOR) * late) / PAY_FALL_SECONDS);
}

/** What a dish is worth at the full rate, raises included. */
export function fullPrice({ raises }: Pick<Farm, "raises">, dish: DishId): number {
  return DISHES[dish].price * (1 + raises * RAISE_SHARE);
}

/** Money for handing over a dish now. Nothing if the van is still on its way, or gone. */
export function payNow(farm: Farm, dish: DishId, bonus = 0): number {
  const isOpen = vanIsHere(farm) && farm.report.orderMet === null;
  return isOpen ? Math.round(fullPrice(farm, dish) * (1 + bonus) * payRate(farm.secondsLeft, vanArrives(farm))) : 0;
}

/** What a dish put in the crate now earns: in full when the van comes, or what it pays at once once it is here. */
export function crateWorth(farm: Farm, dish: DishId, bonus = 0): number {
  return vanIsHere(farm) ? payNow(farm, dish, bonus) : Math.round(fullPrice(farm, dish) * (1 + bonus));
}

export function isOrderMet({ order, crate }: Pick<Farm, "order" | "crate">): boolean {
  return DISH_IDS.every((dish) => crate[dish] >= order[dish]);
}

function worth(farm: Farm, dishes: DishCounts): number {
  return DISH_IDS.reduce((sum, dish) => sum + dishes[dish] * fullPrice(farm, dish), 0);
}

/** The van pulls up: everything already in the crate is paid in full, and a complete order earns a tip. */
export function welcomeVan(world: World): World {
  const { farm } = world;
  // A van that has settled the order is gone for the day, even if a farm saved under a longer day winds its clock back.
  if (farm.report.orderMet !== null) return world;
  const paid = Math.round(worth(farm, farm.crate) + farm.crateBonus);
  const tip = isOrderMet(farm) ? Math.round(worth(farm, farm.order) * TIP_SHARE) : 0;
  const { report } = farm;
  return {
    ...world,
    farm: {
      ...farm,
      money: farm.money + paid + tip,
      crateBonus: 0,
      report: { ...report, earned: report.earned + paid, tips: report.tips + tip },
    },
    events: [...world.events, { type: "vanArrived", paid, tip }],
  };
}

/** The van leaves: settles the order and the streak, once a day. A raise is kept forever. */
export function sendVanOff(world: World): World {
  const { farm } = world;
  if (farm.report.orderMet !== null) return world;
  // A special order counts as met only if the customer's wish came true too.
  const orderMet = isOrderMet(farm) && (!farm.takingSpecial || isWishMet(farm));
  const streak = orderMet ? farm.streak + 1 : 0;
  const complete = streak >= STREAK_DAYS;
  const special = orderMet ? paySpecial(farm) : { farm, events: [] };
  const rewarded = complete ? streakReward(special.farm) : { farm: special.farm, raised: false };
  const { raised } = rewarded;
  return {
    ...world,
    farm: {
      ...rewarded.farm,
      streak: complete ? 0 : streak,
      report: { ...rewarded.farm.report, orderMet, raised, vanLeaves: Math.min(DAY_SECONDS, Math.round(DAY_SECONDS - farm.secondsLeft)) },
    },
    events: [...world.events, ...special.events, { type: "vanLeft", orderMet, raised }],
  };
}

/** Dishes that need a crop of some land are ordered only once it is bought. */
function isGrowable(dish: DishId, land: Farm["land"]): boolean {
  const needs: Partial<Record<DishId, keyof Farm["land"]>> = DISH_NEEDS_LAND;
  const piece = needs[dish];
  return piece === undefined || land[piece];
}

/** The order for a day: a fair mix of every dish that could have been grown for by then. */
export function orderFor(day: number, random: number, land: Farm["land"] = NO_LAND): readonly [order: DishCounts, random: number] {
  const owned = Object.values(land).filter(Boolean).length;
  const size = Math.min(MAX_ORDER + owned, MAX_ORDER_WITH_LAND, Math.floor((day + DAYS_PER_EXTRA_DISH - 1) / DAYS_PER_EXTRA_DISH));
  const menu = DISH_IDS.filter((dish) => day >= DISH_FROM_DAY[dish] && isGrowable(dish, land));
  const [value, next] = nextRandom(random);
  const first = Math.floor(value * menu.length);
  const picks = Array.from({ length: size }, (_, index) => menu[(first + index) % menu.length]);
  const count = (dish: DishId) => picks.filter((pick) => pick === dish).length;
  return [Object.fromEntries(DISH_IDS.map((dish) => [dish, count(dish)])) as Record<DishId, number>, next];
}

/** What one seed costs in the shop, crop or defensive plant. */
export function seedPrice(seed: SeedId): number {
  return seed in CROPS ? CROPS[seed as CropId].seedPrice : DEFENSES[seed as DefenseId].seedPrice;
}

/** Seeds and upgrades can be bought at any time but at night, when there is fighting to do. */
export function isShopOpen(phase: Farm["phase"]): boolean {
  return phase !== "night";
}

export function buySeeds(world: World, slot: World["players"][number]["slot"], crop: SeedId, count: number): World {
  const { farm } = world;
  const price = seedPrice(crop) * count;
  const isFairCount = Number.isInteger(count) && count >= 1 && count <= MAX_SEEDS_PER_PURCHASE;
  // A seed priced 0 is one the shop does not sell: mushrooms come only from the woodland's beds.
  if (!isShopOpen(farm.phase) || !isFairCount || price > farm.money || seedPrice(crop) === 0) return world;
  return {
    ...world,
    farm: { ...farm, money: farm.money - price, seeds: { ...farm.seeds, [crop]: farm.seeds[crop] + count } },
    events: [...world.events, { type: "bought", slot, crop, count }],
  };
}
