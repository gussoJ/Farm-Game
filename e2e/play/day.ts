// What the player does by day: new land when there is money for it, the order, dishes to sell on top, the field, then the bell.
import type { Locator, Page } from "@playwright/test";
import { DISH_IDS, isOrderMet, vanIsHere } from "../../shared/economy";
import { isReady, isThirsty, tileCenter } from "../../shared/field";
import { hasCropsFor } from "../../shared/kitchen";
import type { View } from "../../shared/snapshot";
import { type CropId, type DishId, type LandId, nearest, type Player, type Point, type SeedId, type Sowable } from "../../shared/state";
import { BELL_SECONDS, CHOP_SECONDS, COMPOST, COMPOST_HEAP, COOK_SECONDS, CROPS, DEFENSES, DISHES, KITCHEN, LAND, SIGN_REACH, TECH, WELL, WORKBENCH } from "../../shared/tuning";
import { isTileOpen } from "../../shared/world";
import { owedChoices } from "../../shared/workshop";
import { TECH_NAMES } from "../../client/src/names";
import { suggestDish, underWay } from "../../client/src/recipe";
import { type Hands, sleep } from "./hands";
import { feedTarget, isCompostWanted, sowableFor } from "./sowing";
import { turretToBuy } from "./turrets";

/** Where the player stands to use something: in front of it, toward the farm, in meters. */
const IN_FRONT = 0.9;
/** Close enough to a tile to plant, water or pick it, in meters. */
const TILE_NEAR = 1.4;
const KITCHEN_NEAR = 0.5;
/** Seeds of a kind worth buying more of when fewer are left. */
const FEW_SEEDS = 6;
/** The bigger bundle the shop sells. */
const BUY_COUNT = 5;
/** A little over the second a land's sign asks for, in ms. */
const LAND_HOLD_MS = 1400;
/** How long a shop tab or a Buy button may take to answer a click, in milliseconds. */
const TAB_MS = 5000;
/** How often it looks whether a purchase has gone through, in milliseconds. */
const SETTLES_MS = 100;

export interface Job {
  /** Same key, same job: no new reaction needed. */
  readonly key: string;
  readonly to: Point;
  readonly near: number;
  /** `now` is the farm as it is when the player gets there. */
  readonly act: (hands: Hands, now: View) => Promise<void>;
}

/** Beside the crate, on the kitchen's side, in meters. Its front corner held the player against the crate when it came from the stoves. */
const CRATE_SIDE = 1.1;

const front = (spot: Point): Point => ({ x: spot.x, z: spot.z + IN_FRONT });
const press = (hands: Hands) => hands.key("KeyE", 80);

const LAND_IDS = Object.keys(LAND) as readonly LandId[];

function landJob({ land, money }: View): Job | null {
  const next = LAND_IDS.filter((id) => !land[id]).sort((a, b) => LAND[a].price - LAND[b].price)[0];
  if (!next || money < LAND[next].price) return null;
  return { key: `land ${next}`, to: LAND[next].sign, near: SIGN_REACH - 0.6, act: (hands) => hands.key("KeyE", LAND_HOLD_MS) };
}

function kitchenJob(view: View, me: Player): Job | null {
  if (me.carrying?.cooked) return { key: "deliver", to: { x: KITCHEN.crate.x - CRATE_SIDE, z: KITCHEN.crate.z }, near: KITCHEN_NEAR, act: press };
  const freeStove = KITCHEN.stoves.find((_, index) => view.stoves[index] === null);
  if (me.carrying && freeStove) return { key: "cook", to: front(freeStove), near: KITCHEN_NEAR, act: press };
  const done = KITCHEN.stoves.find((_, index) => (view.stoves[index]?.seconds ?? 0) >= COOK_SECONDS);
  if (done && !me.carrying) return { key: `take ${done.x}`, to: front(done), near: KITCHEN_NEAR, act: press };
  const dish = suggestDish(view);
  // The crate pays for every dish, so once the whole order is under way the rest of the crops are cooked to sell.
  const isWanted = underWay(view, dish) < view.order[dish] || DISH_IDS.every((each) => underWay(view, each) >= view.order[each]);
  const boardIsFree = view.players.every((each) => each.slot === me.slot || each.chopping === null);
  if (me.carrying || !freeStove || !isWanted || !boardIsFree || !hasCropsFor(view.crops, dish)) return null;
  return { key: "chop", to: front(KITCHEN.board), near: KITCHEN_NEAR, act: (hands) => hands.key("KeyE", (CHOP_SECONDS + 0.4) * 1000) };
}

function fieldJob(view: View, me: Player): Job | null {
  const tiles = view.tiles.map((tile, index) => ({ ...tileCenter(index), tile, index }));
  const ripe = nearest(me, tiles.filter(({ tile }) => isReady(tile)));
  if (ripe) return { key: `pick ${ripe.index}`, to: ripe, near: TILE_NEAR, act: async (hands) => { await hands.aim(ripe, true); await press(hands); } };
  const dry = nearest(me, tiles.filter(({ tile }) => isThirsty(tile)));
  if (dry && me.water === 0) return { key: "well", to: { x: WELL.x + 1.6, z: WELL.z }, near: KITCHEN_NEAR, act: press };
  if (dry) return { key: `water ${dry.index}`, to: dry, near: TILE_NEAR, act: async (hands) => { if (await hands.take("can", "can")) await hands.click(dry); } };
  return compostJob(view, me) ?? plantJob(view, me);
}

/** Sows the chosen seed or compost on a tile. */
const sowJob = (key: string, tile: number, what: Sowable): Job => {
  const spot = tileCenter(tile);
  return { key, to: spot, near: TILE_NEAR, act: async (hands) => { if (await hands.choose(what)) await hands.click(spot); } };
};

/** Once the field is picked and watered: baskets made at the heap from spare tops, all in one go, then spread on growing crops not on rich soil. */
function compostJob(view: View, me: Player): Job | null {
  if (isCompostWanted(view)) return { key: "compost", to: COMPOST_HEAP, near: COMPOST.reach - 0.6, act: press };
  const poor = feedTarget(view, me);
  return poor === null ? null : sowJob(`feed ${poor}`, poor, "compost");
}

function plantJob(view: View, me: Player): Job | null {
  const bare = nearest(me, view.tiles.flatMap((tile, index) => (!tile.crop && !tile.guard && isTileOpen(index, view.land) ? [{ ...tileCenter(index), index }] : [])));
  const what = bare ? sowableFor(view, bare.index) : null;
  return bare && what ? sowJob(`plant ${bare.index}`, bare.index, what) : null;
}

function bellJob(view: View): Job | null {
  if (!vanIsHere(view) || !isOrderMet(view)) return null;
  return { key: "bell", to: { x: WELL.x + 1.6, z: WELL.z }, near: KITCHEN_NEAR, act: (hands) => hands.key("KeyE", (BELL_SECONDS + 0.4) * 1000) };
}

/** A free special still to pick for a weapon at level 2: at the workbench Q looks at the first of the two, then E takes it. */
function specialJob(view: View): Job | null {
  const [weapon] = owedChoices(view);
  if (!weapon) return null;
  const pick = async (hands: Hands) => {
    await hands.key("KeyQ", 80);
    await press(hands);
  };
  return { key: `special ${weapon}`, to: front(WORKBENCH), near: KITCHEN_NEAR, act: pick };
}

/** The one thing to do now by day, or null for nothing. */
export function dayJob(view: View, me: Player): Job | null {
  return (me.carrying ? null : (specialJob(view) ?? landJob(view))) ?? kitchenJob(view, me) ?? fieldJob(view, me) ?? bellJob(view);
}

/** Marigolds for a field that has none, first if there is money to spare; else the crop the order uses most that is running low. */
export function seedToBuy(view: View): SeedId | null {
  const guards = DEFENSES.marigold.seedPrice * BUY_COUNT;
  const hasMarigolds = view.seeds.marigold > 0 || view.tiles.some(({ guard }) => guard?.kind === "marigold");
  const wantsGuards = !hasMarigolds && view.money >= guards;
  if (wantsGuards && view.money >= guards * 2) return "marigold";
  const needs = (dish: DishId, crop: CropId): number => (DISHES[dish].needs as Partial<Record<CropId, number>>)[crop] ?? 0;
  const wanted = (crop: CropId) => DISH_IDS.reduce((sum, dish) => sum + view.order[dish] * needs(dish, crop), 0);
  // A seed priced 0 is not sold: mushrooms grow only in the woodland.
  const sold = (Object.keys(CROPS) as CropId[]).filter((crop) => CROPS[crop].seedPrice > 0);
  const low = sold.filter((crop) => view.seeds[crop] < FEW_SEEDS && view.money >= CROPS[crop].seedPrice * BUY_COUNT);
  const crop = low.sort((a, b) => wanted(b) - wanted(a) || CROPS[b].seedPrice - CROPS[a].seedPrice)[0];
  return crop ?? (wantsGuards ? "marigold" : null);
}

/** Clicks a Buy button. False when it went grey first: the partner spends the same purse, and a click would wait for it forever. */
const buys = (button: Locator): Promise<boolean> => button.click({ timeout: TAB_MS }).then(() => true, () => false);

/** Buys one sensible thing in the morning shop: seeds that are running low, or else the Big Watering Can. Returns what it bought. */
export async function shop(page: Page, view: View): Promise<string | null> {
  const crop = seedToBuy(view);
  const shopPanel = page.locator("#shop");
  // A tab that was renamed fails the run at once, instead of waiting for it forever.
  const openTab = (name: string) => shopPanel.getByRole("tab", { name, exact: true }).click({ timeout: TAB_MS });
  if (crop) {
    await openTab("Seeds");
    const button = shopPanel.getByRole("button", { name: new RegExp(`^Buy ${BUY_COUNT} ${crop} seeds for`, "i") });
    if ((await button.count()) === 0 || !(await button.first().isEnabled())) return null;
    return (await buys(button.first())) ? `${BUY_COUNT} ${crop} seeds` : null;
  }
  if (view.tech.bigCan >= TECH.bigCan.limit || view.money < TECH.bigCan.price) return null;
  await openTab("Farm");
  const can = shopPanel.getByRole("button", { name: new RegExp(`^Buy the Big Watering Can for ${TECH.bigCan.price}$`) });
  if ((await can.count()) === 0) return null;
  return (await buys(can.first())) ? "the Big Watering Can" : null;
}

/** Buys turrets one after the other in the order a pair would, for as long as there is money. `farm` is the farm as it is at that moment. Returns what it bought. */
export async function shopForTurrets(page: Page, farm: () => View | null): Promise<string | null> {
  const shopPanel = page.locator("#shop");
  const bought: string[] = [];
  for (let view = farm(); view?.phase === "morning"; view = farm()) {
    const id = turretToBuy(view);
    if (!id) break;
    const owned = view.tech[id];
    await shopPanel.getByRole("tab", { name: "Farm", exact: true }).click({ timeout: TAB_MS });
    const row = shopPanel.locator("#upgrades > li").filter({ has: page.getByText(TECH_NAMES[id], { exact: true }) });
    if (!(await buys(row.getByRole("button")))) break;
    // The server has the last word, and the next price follows from it.
    const until = Date.now() + TAB_MS;
    while ((farm()?.tech[id] ?? 0) <= owned && Date.now() < until) await sleep(SETTLES_MS);
    if ((farm()?.tech[id] ?? 0) <= owned) break;
    bought.push(TECH_NAMES[id]);
  }
  return bought.join(", ") || null;
}

/** Buys this player one thing of their own from the Gear tab: something to wear, or a weapon's blueprint. Returns what it bought. */
export async function shopForSelf(page: Page, first: "blueprint" | "wear"): Promise<string | null> {
  const shopPanel = page.locator("#shop");
  await shopPanel.getByRole("tab", { name: "Gear", exact: true }).click({ timeout: TAB_MS });
  const shelves = first === "blueprint" ? ["#weapon-prints", "#wear"] : ["#wear", "#weapon-prints"];
  for (const shelf of shelves) {
    const button = shopPanel.locator(`${shelf} button:enabled[aria-label^="Buy the"]`).first();
    if ((await button.count()) === 0) continue;
    const label = (await button.getAttribute("aria-label")) ?? "";
    // By its own label, so the click cannot slide to another thing once this one is out of reach.
    if (!(await buys(shopPanel.locator(`${shelf} button[aria-label="${label}"]`)))) continue;
    return label.replace(/^Buy the (.+?) for .*$/, "the $1");
  }
  return null;
}
