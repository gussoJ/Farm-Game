// What the player does by day: the order first, then the field, then the bell.
import type { Page } from "@playwright/test";
import { vanHasLeft } from "../../shared/bell";
import { DISH_IDS } from "../../shared/economy";
import { isReady, tileCenter } from "../../shared/field";
import { hasCropsFor } from "../../shared/kitchen";
import type { View } from "../../shared/snapshot";
import { type CropId, type DishId, nearest, type Player, type Point } from "../../shared/state";
import { BELL_SECONDS, CHOP_SECONDS, COOK_SECONDS, CROPS, DISHES, KITCHEN, TECH, WELL } from "../../shared/tuning";
import { suggestDish, underWay } from "../../client/src/recipe";
import type { Hands } from "./hands";

/** Where the player stands to use something: in front of it, toward the farm, in meters. */
const IN_FRONT = 0.9;
/** Close enough to a tile to plant, water or pick it, in meters. */
const TILE_NEAR = 1.4;
const KITCHEN_NEAR = 0.5;
/** Seeds of a kind worth buying more of when fewer are left. */
const FEW_SEEDS = 6;
/** The bigger bundle the shop sells. */
const BUY_COUNT = 5;

export interface Job {
  /** Same key, same job: no new reaction needed. */
  readonly key: string;
  readonly to: Point;
  readonly near: number;
  /** `now` is the farm as it is when the player gets there. */
  readonly act: (hands: Hands, now: View) => Promise<void>;
}

const front = (spot: Point): Point => ({ x: spot.x, z: spot.z + IN_FRONT });
const press = (hands: Hands) => hands.key("KeyE", 80);

function kitchenJob(view: View, me: Player): Job | null {
  if (me.carrying?.cooked) return { key: "deliver", to: front(KITCHEN.crate), near: KITCHEN_NEAR, act: press };
  const freeStove = KITCHEN.stoves.find((_, index) => view.stoves[index] === null);
  if (me.carrying && freeStove) return { key: "cook", to: front(freeStove), near: KITCHEN_NEAR, act: press };
  const done = KITCHEN.stoves.find((_, index) => (view.stoves[index]?.seconds ?? 0) >= COOK_SECONDS);
  if (done && !me.carrying) return { key: `take ${done.x}`, to: front(done), near: KITCHEN_NEAR, act: press };
  const dish = suggestDish(view);
  const isWanted = underWay(view, dish) < view.order[dish];
  const boardIsFree = view.players.every((each) => each.slot === me.slot || each.chopping === null);
  if (me.carrying || !freeStove || !isWanted || !boardIsFree || !hasCropsFor(view.crops, dish)) return null;
  return { key: "chop", to: front(KITCHEN.board), near: KITCHEN_NEAR, act: (hands) => hands.key("KeyE", (CHOP_SECONDS + 0.4) * 1000) };
}

function fieldJob(view: View, me: Player): Job | null {
  const tiles = view.tiles.map((tile, index) => ({ ...tileCenter(index), tile, index }));
  const ripe = nearest(me, tiles.filter(({ tile }) => isReady(tile)));
  if (ripe) return { key: `pick ${ripe.index}`, to: ripe, near: TILE_NEAR, act: async (hands) => { await hands.aim(ripe, true); await press(hands); } };
  const dry = nearest(me, tiles.filter(({ tile }) => tile.crop && !tile.watered && !isReady(tile)));
  if (dry && me.water === 0) return { key: "well", to: { x: WELL.x + 1.6, z: WELL.z }, near: KITCHEN_NEAR, act: press };
  if (dry) return { key: `water ${dry.index}`, to: dry, near: TILE_NEAR, act: async (hands) => { if (await hands.take("can", "can")) await hands.click(dry); } };
  const bare = nearest(me, tiles.filter(({ tile }) => !tile.crop));
  const hasSeeds = Object.values(view.seeds).some((count) => count > 0);
  if (bare && hasSeeds) return { key: `plant ${bare.index}`, to: bare, near: TILE_NEAR, act: async (hands) => { if (await hands.take("seeds", "seeds")) await hands.click(bare); } };
  return null;
}

function bellJob(view: View): Job | null {
  if (!vanHasLeft(view)) return null;
  return { key: "bell", to: { x: WELL.x + 1.6, z: WELL.z }, near: KITCHEN_NEAR, act: (hands) => hands.key("KeyE", (BELL_SECONDS + 0.4) * 1000) };
}

/** The one thing to do now by day, or null for nothing. */
export function dayJob(view: View, me: Player): Job | null {
  return kitchenJob(view, me) ?? fieldJob(view, me) ?? bellJob(view);
}

/** The crop the order uses most that is running low. */
function seedToBuy(view: View): CropId | null {
  const needs = (dish: DishId, crop: CropId): number => (DISHES[dish].needs as Partial<Record<CropId, number>>)[crop] ?? 0;
  const wanted = (crop: CropId) => DISH_IDS.reduce((sum, dish) => sum + view.order[dish] * needs(dish, crop), 0);
  const low = (Object.keys(CROPS) as CropId[]).filter((crop) => view.seeds[crop] < FEW_SEEDS && view.money >= CROPS[crop].seedPrice * BUY_COUNT);
  return low.sort((a, b) => wanted(b) - wanted(a) || CROPS[b].seedPrice - CROPS[a].seedPrice)[0] ?? null;
}

/** Buys one sensible thing in the morning shop: seeds that are running low, or else the Big Watering Can. Returns what it bought. */
export async function shop(page: Page, view: View): Promise<string | null> {
  const crop = seedToBuy(view);
  const shopPanel = page.locator("#shop");
  if (crop) {
    const button = shopPanel.getByRole("button", { name: new RegExp(`^Buy ${BUY_COUNT} ${crop} seeds for`, "i") });
    if ((await button.count()) === 0 || !(await button.first().isEnabled())) return null;
    await button.first().click();
    return `${BUY_COUNT} ${crop} seeds`;
  }
  if (view.tech.bigCan >= TECH.bigCan.limit || view.money < TECH.bigCan.price) return null;
  const can = shopPanel.getByRole("button", { name: /^Buy .*for 80$/ });
  if ((await can.count()) === 0) return null;
  await can.first().click();
  return "the Big Watering Can";
}

