import { payNow } from "./economy";
import {
  type CropCounts,
  type CropId,
  type DishId,
  distance,
  type Farm,
  type GameEvent,
  mapChanged,
  nearest,
  type Player,
  type Pot,
  type World,
} from "./state";
import { heatPot } from "./tech";
import { CHOP_SECONDS, COOK_SECONDS, DISHES, DONE_SECONDS, KITCHEN, KITCHEN_REACH, WARNING_SECONDS } from "./tuning";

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

function spendCrops(crops: CropCounts, dish: DishId): CropCounts {
  return needsOf(dish).reduce<CropCounts>((left, [crop, count]) => ({ ...left, [crop]: left[crop] - count }), crops);
}

const isNear = (player: Player, spot: { readonly x: number; readonly z: number }) =>
  distance(player, spot) <= KITCHEN_REACH;

/** The closest stove in reach whose pot passes the test. */
function findStove(farm: Farm, player: Player, fits: (pot: Pot | null) => boolean): number | null {
  const options = KITCHEN.stoves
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
  const boardIsFree = players.every((other) => other.slot === player.slot || other.chopping === null);
  const canChop = dish !== null && boardIsFree && isNear(player, KITCHEN.board) && hasCropsFor(farm.crops, dish);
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
      const stoves = replace(farm.stoves, use.stove, { dish: carrying.dish, seconds: 0 });
      return finish({ carrying: null }, { stoves }, { type: "cooking", slot, stove: use.stove, dish: carrying.dish });
    }
    case "take": {
      const pot = farm.stoves[use.stove];
      if (!pot) return world;
      return finish(
        { carrying: { dish: pot.dish, cooked: true }, firing: false, tapped: false },
        { stoves: replace(farm.stoves, use.stove, null) },
        { type: "taken", slot, stove: use.stove, dish: pot.dish },
      );
    }
    case "deliver": {
      if (!carrying) return world;
      const { dish } = carrying;
      const paid = payNow(farm, dish);
      return finish(
        { carrying: null },
        {
          crate: { ...farm.crate, [dish]: farm.crate[dish] + 1 },
          money: farm.money + paid,
          report: { ...farm.report, earned: farm.report.earned + paid },
        },
        { type: "delivered", slot, dish, paid },
      );
    }
  }
}

/** Keeps chopping for whoever still holds interact at the board. The crops are used up only at the end. */
function chop(world: World, seconds: number): World {
  let { crops } = world.farm;
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    if (!player.chopping) return player;
    const { dish } = player.chopping;
    if (player.hp === 0 || !isNear(player, KITCHEN.board) || !hasCropsFor(crops, dish)) return { ...player, chopping: null };
    const progress = player.chopping.seconds + seconds;
    if (progress < CHOP_SECONDS) return { ...player, chopping: { dish, seconds: progress } };
    crops = spendCrops(crops, dish);
    events.push({ type: "chopped", slot: player.slot, dish });
    return { ...player, chopping: null, carrying: { dish, cooked: false } };
  });
  if (players === world.players) return world;
  const farm = crops === world.farm.crops ? world.farm : { ...world.farm, crops };
  return { ...world, farm, players, events: [...world.events, ...events] };
}

function heat(world: World, seconds: number): World {
  const events: GameEvent[] = [];
  const stoves = mapChanged(world.farm.stoves, (pot, stove) => {
    if (!pot) return pot;
    const next = heatPot(pot, seconds, world.farm);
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
