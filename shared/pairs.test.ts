// Simulated pairs over ten days, to weigh prices and what good crops are worth. The kitchen, the van and the vote run on the
// real clock by the real rules, so a pair sells only what its stoves can cook in the day and is paid as the game pays.
// Walking is left out but for the run to the crate, the field is the second player's work and taken to fit in the day,
// and nights cost nothing.
import { describe, expect, test } from "vitest";
import { buySeeds, DISH_IDS, seedPrice } from "./economy";
import { doFarm, sow } from "./farming";
import { isReady, isThirsty, tileCenter } from "./field";
import { harvestAt } from "./harvest";
import { hasCropsFor, type KitchenUse, stepKitchen, useKitchen } from "./kitchen";
import { stepDay } from "./bell";
import { endNight, startDayIfReady, stepClock } from "./phases";
import { neighborsOf } from "./soil";
import { type CropId, distance, type DishId, isWeaponHolder, newFarm, newPlayer, NO_FINE, type Point, type Sowable, type World } from "./state";
import { playerIn } from "./testWorld";
import { isTileOpen } from "./world";
import { BLUEPRINTS, CHOP_SECONDS, COMPOST, COMPOST_HEAP, COOK_SECONDS, DAY_SECONDS, DISHES, KITCHEN, LAND, LIKES, PICK, SOIL, SPRINT_SPEED } from "./tuning";

const DAYS = 10;
const FARMS = [1, 2, 3, 4, 5, 6, 7, 8];
/** Tops a careful pair keeps for its weapons before making compost of the rest. */
const AMMO_KEPT = 20;
/** What the field grows once orders ask for more than soup: carrots, then tomatoes from day 2, pumpkins from day 3. */
const MIX: readonly CropId[] = ["carrot", "tomato", "carrot", "pumpkin"];
/** Seconds of game time between two looks at the clock. Chopping and cooking take whole multiples of it. */
const STEP = 0.5;
/** Seconds to carry a dish from the stoves to the crate and come back, at a run. */
const CRATE_RUN = (2 * distance(KITCHEN.stoves[0], KITCHEN.crate)) / SPRINT_SPEED;
/** Most dishes the stoves could finish in a day, if the first is chopped as the day begins and none ever waits. */
const MOST_A_DAY = KITCHEN.stoves.length * Math.floor((DAY_SECONDS - CHOP_SECONDS) / COOK_SECONDS);

interface Pair {
  /** The crop for each empty tile, in the order the tiles are sown. */
  readonly sow: (world: World, empty: readonly number[]) => readonly [World, readonly CropId[]];
  readonly composts: boolean;
}

const moved = (world: World, to: Point): World => ({ ...world, players: world.players.map((each) => (each.slot === 0 ? { ...each, x: to.x, z: to.z } : each)) });
const allReady = (world: World): World => ({ ...world, players: world.players.map((each) => ({ ...each, ready: true })) });

function wanted(day: number, count: number): readonly CropId[] {
  const mix = MIX.filter((crop) => crop === "carrot" || (crop === "tomato" ? day >= 2 : day >= 3));
  return Array.from({ length: count }, (_, index) => mix[index % mix.length] ?? "carrot");
}

/** Buys the seeds for these crops one by one while the money lasts. A crop it cannot pay for becomes a carrot. */
function buyFor(world: World, crops: readonly CropId[]): readonly [World, readonly CropId[]] {
  return crops.reduce<readonly [World, readonly CropId[]]>(([now, chosen], crop) => {
    const has = (seed: CropId) => now.farm.seeds[seed] > chosen.filter((each) => each === seed).length;
    const pick = has(crop) || now.farm.money >= seedPrice(crop) ? crop : "carrot";
    return [has(pick) ? now : buySeeds(now, 0, pick, 1), [...chosen, pick]];
  }, [world, []]);
}

/** Plants in tile order, whatever comes next in the day's mix. */
const average: Pair = { sow: (world, empty) => buyFor(world, wanted(world.farm.day, empty.length)), composts: false };
/** Carrots everywhere. */
const plain: Pair = { sow: (world, empty) => buyFor(world, empty.map(() => "carrot")), composts: false };

/** The same mix, but each crop where it has a liked neighbor, or is one, and not where it grew last. */
function arrange(world: World, empty: readonly number[], crops: readonly CropId[]): readonly CropId[] {
  const placed = new Map<number, CropId>();
  const left = [...crops];
  const cropAt = (tile: number): string | null => placed.get(tile) ?? world.farm.tiles[tile]?.crop ?? world.farm.tiles[tile]?.guard?.kind ?? null;
  const score = (tile: number, crop: CropId): number => {
    const sides = neighborsOf(tile).map(cropAt);
    const liked = sides.includes(LIKES[crop]) ? 2 : 0;
    const likedBy = sides.some((side) => side !== null && side in LIKES && LIKES[side as CropId] === crop) ? 1 : 0;
    return liked + likedBy - (world.farm.tiles[tile]?.last === crop ? 3 : 0);
  };
  for (const tile of empty) {
    const best = [...new Set(left)].sort((a, b) => score(tile, b) - score(tile, a))[0];
    if (!best) break;
    placed.set(tile, best);
    left.splice(left.indexOf(best), 1);
  }
  return empty.map((tile) => placed.get(tile) ?? "carrot");
}

const careful: Pair = {
  sow: (world, empty) => {
    const [bought, crops] = buyFor(world, wanted(world.farm.day, empty.length));
    return [bought, arrange(bought, empty, crops)];
  },
  composts: true,
};

/** Time passes as on the server by day, without walking or fighting: the board, the stoves, the vote, the van and the clock. */
function pass(world: World, seconds: number): World {
  let now = world;
  for (let left = seconds; left > 1e-9 && now.farm.phase === "day"; left -= STEP) {
    const step = Math.min(STEP, left);
    now = stepClock(stepDay(stepKitchen(now, step), step), step);
  }
  return now;
}

const cookAt = (world: World, use: KitchenUse): World => useKitchen(world, playerIn(world, 0), use);

/** The order's missing dishes first, then the dearest dish the store still allows. */
function nextDish({ farm }: World): DishId | undefined {
  const planned = (dish: DishId) => farm.crate[dish] + farm.stoves.filter((pot) => pot?.dish === dish).length;
  const byPrice = [...DISH_IDS].sort((a, b) => DISHES[b].price - DISHES[a].price);
  const ordered = DISH_IDS.find((dish) => planned(dish) < farm.order[dish] && hasCropsFor(farm.crops, dish));
  return ordered ?? byPrice.find((dish) => hasCropsFor(farm.crops, dish));
}

/** Chops a dish for each stove and puts it on, lets them cook, then runs each to the crate. */
function batch(world: World): World {
  let now = world;
  for (let stove = 0; stove < KITCHEN.stoves.length; stove += 1) {
    const dish = nextDish(now);
    if (!dish) break;
    now = cookAt(pass(cookAt(now, { kind: "chop", dish }), CHOP_SECONDS), { kind: "cook", stove });
  }
  const full = now.farm.stoves.flatMap((pot, stove) => (pot ? [stove] : []));
  return full.reduce((each, stove) => cookAt(pass(cookAt(each, { kind: "take", stove }), CRATE_RUN), { kind: "deliver" }), pass(now, COOK_SECONDS));
}

/** Cooks while there are crops and time for one more round of the stoves. */
function kitchen(world: World): World {
  const round = KITCHEN.stoves.length * (CHOP_SECONDS + CRATE_RUN) + COOK_SECONDS;
  let now = moved(world, KITCHEN.board);
  while (now.farm.phase === "day" && now.farm.secondsLeft > round && nextDish(now)) now = batch(now);
  return now;
}

/** Picks every ripe crop, one pick after another. */
function harvest(world: World): World {
  const ripe = world.farm.tiles.flatMap((tile, index) => (isReady(tile) ? [index] : []));
  const picked = ripe.reduce((now, tile) => (now.farm.tiles[tile] && isReady(now.farm.tiles[tile]) ? harvestAt(now, 0, tile) : now), world);
  return pass(picked, ripe.length * PICK.seconds);
}

const sowAt = (world: World, tile: number, what: Sowable): World => {
  const there = moved(world, tileCenter(tile));
  return sow(there, playerIn(there, 0), tile, what);
};

function plant(world: World, pair: Pair): World {
  const empty = world.farm.tiles.flatMap((tile, index) => (tile.crop === null && tile.guard === null && isTileOpen(index, world.farm.land) ? [index] : []));
  const [bought, crops] = pair.sow(world, empty);
  return empty.reduce((now, tile, index) => sowAt(now, tile, crops[index] ?? "carrot"), bought);
}

function compost(world: World): World {
  let now = moved(world, COMPOST_HEAP);
  while (Object.values(now.farm.byproducts).some((count) => count >= AMMO_KEPT + COMPOST.byproducts)) now = doFarm(now, playerIn(now, 0), { kind: "compost" });
  const poor = now.farm.tiles.flatMap((tile, index) => (tile.soil < SOIL.most && tile.crop !== null ? [index] : []));
  return poor.reduce((each, tile) => sowAt(each, tile, "compost"), now);
}

const water = (world: World): World => ({ ...world, farm: { ...world.farm, tiles: world.farm.tiles.map((tile) => (isThirsty(tile) ? { ...tile, watered: true } : tile)) } });

const sold = (world: World): number => world.events.filter((event) => event.type === "delivered").length;

/** One day and its night: pick, cook and sell, vote the day over, then sow, compost and water at dusk, and a night that costs nothing. */
function day(world: World, pair: Pair, fine: boolean): { readonly world: World; readonly dishes: number } {
  const picked = harvest(startDayIfReady(allReady(world)));
  const judged = fine ? picked : { ...picked, farm: { ...picked.farm, fine: NO_FINE } };
  const cooked = kitchen(judged);
  const sown = plant(pass(allReady(cooked), STEP), pair);
  const tended = water(pair.composts ? compost(sown) : sown);
  return { world: { ...endNight(tended, 0), events: [] }, dishes: sold(cooked) };
}

const start = (seed: number): World => ({ farm: newFarm(seed), players: [newPlayer(0, "One"), newPlayer(1, "Two")], shots: [], events: [] });

/** Money at each dawn and dishes sold each day, day 1 first. `fine` false counts every crop as plain. */
function play(pair: Pair, seed: number, fine: boolean): readonly { readonly money: number; readonly dishes: number }[] {
  const days: { readonly money: number; readonly dishes: number }[] = [];
  let world = start(seed);
  for (let count = 0; count < DAYS; count += 1) {
    const next = day(world, pair, fine);
    world = next.world;
    days.push({ money: world.farm.money, dishes: next.dishes });
  }
  return days;
}

/** Money after each day, averaged over the farms. */
function moneyByDay(pair: Pair, fine = true): readonly number[] {
  const runs = FARMS.map((seed) => play(pair, seed, fine));
  return Array.from({ length: DAYS }, (_, index) => runs.reduce((sum, run) => sum + (run[index]?.money ?? 0), 0) / FARMS.length);
}

describe("the simulated kitchen", () => {
  test("sells no more in a day than the clock and the stoves allow, even with crops for a hundred dishes", () => {
    const plenty = start(1);
    const stocked = { ...plenty, farm: { ...plenty.farm, crops: { ...plenty.farm.crops, carrot: 200 } } };

    const dishes = sold(kitchen(startDayIfReady(allReady(stocked))));

    expect(dishes).toBeGreaterThan(MOST_A_DAY / 3);
    expect(dishes).toBeLessThanOrEqual(MOST_A_DAY);
  });

  test("never sells more in a day than the stoves allow, on any farm", () => {
    for (const pair of [average, careful, plain]) expect(Math.max(...play(pair, 1, true).map(({ dishes }) => dishes))).toBeLessThanOrEqual(MOST_A_DAY);
  });
});

describe("simulated pairs over ten days", () => {
  const last = (money: readonly number[]) => money[money.length - 1] ?? 0;
  /** How much more a pair ends with because its good and golden crops pay more, against the same pair with plain crops only. */
  const gain = (pair: Pair) => last(moneyByDay(pair)) / last(moneyByDay(pair, false)) - 1;

  test("good crops raise an average pair's money by at most about 15%, so they are a reward and not the economy", () => {
    expect(gain(average)).toBeGreaterThan(0.05);
    expect(gain(average)).toBeLessThan(0.15);
  });

  test("a pair that rotates, pairs neighbors and composts gains far more from quality, carrots everywhere almost nothing", () => {
    expect(gain(careful)).toBeGreaterThan(gain(average) * 2);
    expect(gain(plain)).toBeLessThan(0.03);
  });
});

describe("what a pair that saves can buy, and when", () => {
  /** The first day whose morning finds the money there. Money after day one is there on the morning of day two. */
  const dayFor = (money: readonly number[], price: number) => money.findIndex((each) => each >= price) + 2;
  const cheapest = (prices: readonly number[]) => Math.min(...prices);
  const weaponBlueprint = cheapest(Object.values(BLUEPRINTS).filter(({ holder }) => isWeaponHolder(holder)).map(({ price }) => price));
  const firstLand = cheapest(Object.values(LAND).map(({ price }) => price));
  const averageMoney = moneyByDay(average);

  test("an average pair can pay for its first weapon blueprint on day 4 or 5, and for its first piece of land on day 6 to 8", () => {
    expect(dayFor(averageMoney, weaponBlueprint)).toBeGreaterThanOrEqual(4);
    expect(dayFor(averageMoney, weaponBlueprint)).toBeLessThanOrEqual(5);
    expect(dayFor(averageMoney, firstLand)).toBeGreaterThanOrEqual(6);
    expect(dayFor(averageMoney, firstLand)).toBeLessThanOrEqual(8);
  });

  test("a careful pair ends ten days with at least a quarter more money than an average one", () => {
    expect(moneyByDay(careful)[DAYS - 1] ?? 0).toBeGreaterThanOrEqual(1.25 * (averageMoney[DAYS - 1] ?? 0));
  });

  test("carrots everywhere is no trap: such a pair has its first piece of land at most a day after an average pair", () => {
    expect(dayFor(moneyByDay(plain), firstLand)).toBeLessThanOrEqual(dayFor(averageMoney, firstLand) + 1);
  });
});
