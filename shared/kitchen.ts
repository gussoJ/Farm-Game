import { crateWorth, fullPrice, payNow, vanIsHere } from "./economy";
import { type Spent, spend, type Store } from "./quality";
import {
  bodyOfSeat,
  type CropCounts,
  type CropId,
  type DishId,
  distance,
  type Farm,
  type GameEvent,
  mapChanged,
  nearest,
  type Player,
  type Point,
  type Pot,
  STOVES,
  type World,
} from "./state";
import { noteDelivery } from "./orders";
import { bodyIn } from "./skills";
import { heatPot } from "./tech";
import { BARN, BLUEPRINT_EFFECTS, CHOP_SECONDS, COOK_SECONDS, DISHES, DONE_SECONDS, KITCHEN, KITCHEN_REACH, WARNING_SECONDS } from "./tuning";

export type StoveStage = "cooking" | "done" | "warning" | "burnt";

/** What the interact key would do in the kitchen. */
export type KitchenUse =
  | { readonly kind: "chop"; readonly dish: DishId }
  | { readonly kind: "cook" | "take"; readonly stove: number }
  | { readonly kind: "deliver" };

export function stoveStage(seconds: number): StoveStage {
  if (seconds < COOK_SECONDS) return "cooking";
  if (seconds < COOK_SECONDS + DONE_SECONDS) return "done";
  return seconds < COOK_SECONDS + DONE_SECONDS + WARNING_SECONDS ? "warning" : "burnt";
}

const needsOf = (dish: DishId) => Object.entries(DISHES[dish].needs) as [CropId, number][];

export function hasCropsFor(crops: CropCounts, dish: DishId): boolean {
  return needsOf(dish).every(([crop, count]) => crops[crop] >= count);
}

/** Takes a dish's crops: the best while the order still wants this dish, else the plainest. */
function spendCrops(farm: Store & Pick<Farm, "crate" | "order">, dish: DishId): Spent {
  const best = farm.crate[dish] < farm.order[dish];
  const needs = needsOf(dish);
  const spent = needs.reduce<Spent>((left, [crop, count]) => {
    const taken = spend(left, crop, count, best);
    return { ...taken, bonus: left.bonus + taken.bonus };
  }, { crops: farm.crops, fine: farm.fine, bonus: 0 });
  // The dish's bonus is the average over its crops, so a dish of golden crops pays double.
  return { ...spent, bonus: spent.bonus / needs.reduce((sum, [, count]) => sum + count, 0) };
}

const isNear = (player: Player, spot: { readonly x: number; readonly z: number }) =>
  distance(player, spot) <= KITCHEN_REACH;

/** The cutting boards in use: the kitchen's, and the barn's once the north grounds are bought. */
export function boardsOf({ land }: Pick<Farm, "land">): readonly Point[] {
  return land.north ? [KITCHEN.board, BARN.board] : [KITCHEN.board];
}

const nearBoard = (farm: Pick<Farm, "land">, player: Player) => boardsOf(farm).find((board) => isNear(player, board));

/** The closest stove in reach whose pot passes the test. The barn's stove works once the north grounds are bought. */
function findStove(farm: Farm, player: Player, fits: (pot: Pot | null) => boolean): number | null {
  const options = STOVES.slice(0, farm.land.north ? STOVES.length : KITCHEN.stoves.length)
    .map((spot, stove) => ({ ...spot, stove }))
    .filter(({ x, z, stove }) => isNear(player, { x, z }) && fits(farm.stoves[stove] ?? null));
  return nearest(player, options)?.stove ?? null;
}

/** The kitchen is open during the day only. `dish` is the recipe the player has picked, if any. */
export function kitchenUse({ farm, players }: World, player: Player, dish: DishId | null): KitchenUse | null {
  // Already chopping: pressing again must not start over.
  if (farm.phase !== "day" || player.chopping) return null;
  const { carrying } = player;
  if (carrying?.cooked) return isNear(player, KITCHEN.crate) ? { kind: "deliver" } : null;
  if (carrying) {
    const stove = findStove(farm, player, (pot) => pot === null);
    return stove === null ? null : { kind: "cook", stove };
  }
  // A dish that could burn comes before starting another.
  const ready = findStove(farm, player, (pot) => pot !== null && stoveStage(pot.seconds) !== "cooking");
  if (ready !== null) return { kind: "take", stove: ready };
  const board = nearBoard(farm, player);
  const boardIsFree = board !== undefined && players.every((other) => other.slot === player.slot || other.chopping === null || (nearBoard(farm, other) ?? board) !== board);
  const canChop = dish !== null && boardIsFree && hasCropsFor(farm.crops, dish);
  return canChop ? { kind: "chop", dish } : null;
}

const replace = (stoves: Farm["stoves"], index: number, pot: Pot | null) =>
  stoves.map((each, at) => (at === index ? pot : each));

export function useKitchen(world: World, player: Player, use: KitchenUse): World {
  const { farm } = world;
  const { slot, carrying } = player;
  const finish = (change: Partial<Player>, farmChange: Partial<Farm>, ...events: GameEvent[]): World => ({
    ...world,
    farm: { ...farm, ...farmChange },
    players: world.players.map((each) => (each.slot === slot ? { ...each, ...change } : each)),
    events: [...world.events, ...events],
  });
  switch (use.kind) {
    case "chop":
      return finish({ chopping: { dish: use.dish, seconds: 0 }, firing: false, tapped: false }, {});
    case "cook": {
      if (!carrying) return world;
      // A big pot takes the crops for a second dish of the same kind, if there are any.
      const isBig = farm.fitted.kitchen === "bigPot" && hasCropsFor(farm.crops, carrying.dish);
      const second = isBig ? spendCrops(farm, carrying.dish) : null;
      const { cookSpeed: speed } = bodyIn(farm);
      const pot = { dish: carrying.dish, seconds: 0, bonus: carrying.bonus ?? 0, ...(second ? { servings: 2, nextBonus: second.bonus } : {}), ...(speed !== 1 && { speed }) };
      const store = second ? { crops: second.crops, fine: second.fine } : {};
      return finish({ carrying: null }, { ...store, stoves: replace(farm.stoves, use.stove, pot) }, { type: "cooking", slot, stove: use.stove, dish: carrying.dish });
    }
    case "take": {
      const pot = farm.stoves[use.stove];
      if (!pot) return world;
      const { nextBonus, ...rest } = pot;
      const left = (pot.servings ?? 1) > 1 ? { ...rest, servings: (pot.servings ?? 1) - 1, bonus: nextBonus ?? pot.bonus } : null;
      return finish(
        { carrying: { dish: pot.dish, cooked: true, bonus: pot.bonus ?? 0 }, firing: false, tapped: false },
        { stoves: replace(farm.stoves, use.stove, left) },
        { type: "taken", slot, stove: use.stove, dish: pot.dish },
      );
    }
    case "deliver": {
      if (!carrying) return world;
      const { dish } = carrying;
      const bonus = carrying.bonus ?? 0;
      const paid = payNow(farm, dish, bonus);
      // Before the van comes, the crate is paid as it arrives, quality included.
      const owed = vanIsHere(farm) ? 0 : fullPrice(farm, dish) * bonus;
      return finish(
        { carrying: null },
        {
          crate: { ...farm.crate, [dish]: farm.crate[dish] + 1 },
          crateBonus: farm.crateBonus + owed,
          special: noteDelivery(farm, bonus),
          money: farm.money + paid,
          report: { ...farm.report, earned: farm.report.earned + paid },
        },
        { type: "delivered", slot, dish, paid, worth: crateWorth(farm, dish, bonus) },
      );
    }
  }
}

/** Keeps chopping for whoever still holds interact at the board. The crops are used up only at the end. */
function chop(world: World, seconds: number): World {
  let store: Store = world.farm;
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    if (!player.chopping) return player;
    const { dish } = player.chopping;
    if (player.hp === 0 || !nearBoard(world.farm, player) || !hasCropsFor(store.crops, dish)) return { ...player, chopping: null };
    const progress = player.chopping.seconds + seconds * bodyOfSeat(world.farm, player.slot).chop;
    if (progress < CHOP_SECONDS) return { ...player, chopping: { dish, seconds: progress } };
    const { bonus, ...left } = spendCrops({ ...world.farm, ...store }, dish);
    store = left;
    events.push({ type: "chopped", slot: player.slot, dish });
    return { ...player, chopping: null, carrying: { dish, cooked: false, bonus } };
  });
  if (players === world.players) return world;
  const farm = store === world.farm ? world.farm : { ...world.farm, ...store };
  return { ...world, farm, players, events: [...world.events, ...events] };
}

const isSlow = (farm: Pick<Farm, "fitted">) => farm.fitted.kitchen === "slowCooker";
/** Just short of the warning: a slow cooker keeps a dish done for as long as it takes. */
const KEPT_DONE = COOK_SECONDS + DONE_SECONDS - 0.001;
const slowCooked = (farm: Pick<Farm, "fitted">, pot: Pot): Pot => (isSlow(farm) ? { ...pot, seconds: Math.min(pot.seconds, KEPT_DONE) } : pot);

function heat(world: World, seconds: number): World {
  const events: GameEvent[] = [];
  const stoves = mapChanged(world.farm.stoves, (pot, stove) => {
    if (!pot) return pot;
    const next = slowCooked(world.farm, heatPot(pot, (isSlow(world.farm) ? 1 / BLUEPRINT_EFFECTS.slowCooker : 1) * seconds, world.farm));
    const stage = stoveStage(next.seconds);
    if (stage === "done" && stoveStage(pot.seconds) === "cooking") events.push({ type: "done", stove });
    if (stage !== "burnt") return next;
    events.push({ type: "burnt", stove });
    return null;
  });
  if (stoves === world.farm.stoves) return world;
  const burnt = events.filter((event) => event.type === "burnt").length;
  const report = burnt === 0 ? world.farm.report : { ...world.farm.report, burnt: world.farm.report.burnt + burnt };
  return { ...world, farm: { ...world.farm, stoves, report }, events: [...world.events, ...events] };
}

export function stepKitchen(world: World, seconds: number): World {
  return heat(chop(world, seconds), seconds);
}
