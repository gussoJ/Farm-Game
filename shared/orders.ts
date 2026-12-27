// Special orders: a named customer offers another order each morning, with a wish. Met, it pays half again and brings a gift;
// missed, it costs only the streak. And the rewards for every third full order in a row.
import { DISH_IDS, fullPrice, isOrderMet, orderFor } from "./economy";
import { nextRandom } from "./random";
import { type BlueprintId, type DefenseId, type DishCounts, type Farm, type Gift, type GameEvent, isWeaponHolder, type Slot, type Special, type Wish, type World } from "./state";
import { BLUEPRINTS, DAY_SECONDS, DEFENSES, DISH_FROM_DAY, MAX_RAISES, QUALITY, SPECIAL, STREAK_REWARDS } from "./tuning";

const BLUEPRINT_IDS = Object.keys(BLUEPRINTS) as readonly BlueprintId[];
const DEFENSE_IDS = Object.keys(DEFENSES) as readonly DefenseId[];

/** One of the options, by a random value from 0 up to 1. */
const pickBy = <T>(options: readonly T[], value: number): T | undefined => options[Math.floor(value * options.length)];

/** A blueprint the farm does not have yet, if any is left. */
export function newBlueprint(owned: readonly BlueprintId[], value: number): BlueprintId | undefined {
  return pickBy(
    BLUEPRINT_IDS.filter((id) => !owned.includes(id)),
    value,
  );
}

type Owners = Pick<Farm, "blueprints" | "outfit" | "second">;

/** Blueprints both seats can use: the farm's, and the weapon blueprints each seat has bought or been given. */
export function ownedByBoth(farm: Owners): readonly BlueprintId[] {
  return [...farm.blueprints, ...farm.outfit.blueprints.filter((id) => farm.second.outfit.blueprints.includes(id))];
}

/** A gift was earned together, so a weapon blueprint goes to each seat that lacks it; any other to the farm. */
function giveBlueprint(farm: Farm, id: BlueprintId): Farm {
  if (!isWeaponHolder(BLUEPRINTS[id].holder)) return farm.blueprints.includes(id) ? farm : { ...farm, blueprints: [...farm.blueprints, id] };
  const add = (outfit: Farm["outfit"]) => (outfit.blueprints.includes(id) ? outfit : { ...outfit, blueprints: [...outfit.blueprints, id] });
  return { ...farm, outfit: add(farm.outfit), second: { ...farm.second, outfit: add(farm.second.outfit) } };
}

function giftFor(farm: Owners, value: number, kind: number): Gift {
  const blueprint = value < SPECIAL.blueprintGifts ? newBlueprint(ownedByBoth(farm), kind) : undefined;
  if (blueprint) return { kind: "blueprint", blueprint };
  return { kind: "seeds", seed: pickBy(DEFENSE_IDS, kind) ?? "marigold", count: SPECIAL.giftSeeds };
}

/** A feast in the order instead of its last dish. */
function withFeast(order: DishCounts): DishCounts {
  const last = [...DISH_IDS].reverse().find((dish) => order[dish] > 0);
  return last ? { ...order, [last]: order[last] - 1, feast: order.feast + 1 } : order;
}

/** The morning's special order, from SPECIAL.fromDay on: its own mix of dishes, a customer, a wish and a gift. */
export function specialFor(farm: Pick<Farm, "land"> & Owners, day: number, random: number): readonly [Special | null, number] {
  if (day < SPECIAL.fromDay) return [null, random];
  const [mix, afterMix] = orderFor(day, random, farm.land);
  const [who, afterWho] = nextRandom(afterMix);
  const [what, afterWhat] = nextRandom(afterWho);
  const [gift, afterGift] = nextRandom(afterWhat);
  const [kind, next] = nextRandom(afterGift);
  const wishes: readonly Wish[] = mix.feast > 0 || !isFeastOn(farm, day) ? ["fine", "early"] : SPECIAL.wishes;
  const wish = pickBy(wishes, what) ?? "fine";
  const order = wish === "feast" ? withFeast(mix) : mix;
  return [{ customer: pickBy(SPECIAL.customers, who) ?? SPECIAL.customers[0], wish, order, gift: giftFor(farm, gift, kind), spoiled: false }, next];
}

const isFeastOn = (farm: Pick<Farm, "land">, day: number) => farm.land.west && day >= DISH_FROM_DAY.feast;

/** Takes the special order or goes back to the regular one, before anything is in the crate. The two orders change places. */
export function chooseOrder(world: World, slot: Slot, special: boolean): World {
  const { farm } = world;
  const crateIsEmpty = DISH_IDS.every((dish) => farm.crate[dish] === 0);
  if (!farm.special || special === farm.takingSpecial || !crateIsEmpty || farm.phase === "night" || (farm.phase !== "morning" && farm.report.orderMet !== null)) return world;
  return {
    ...world,
    farm: { ...farm, order: farm.special.order, special: { ...farm.special, order: farm.order }, takingSpecial: special },
    events: [...world.events, { type: "chosenOrder", slot, special }],
  };
}

/** A dish going into the crate: one of plain crops spoils a wish for all good or better. */
export function noteDelivery(farm: Farm, bonus: number): Farm["special"] {
  const { special } = farm;
  return special && farm.takingSpecial && special.wish === "fine" && bonus < QUALITY.bonus.good ? { ...special, spoiled: true } : special;
}

/** Noon has passed without the whole order in the crate: a wish for it by noon can no longer come true. */
export function passNoon(farm: Farm): Farm {
  const { special } = farm;
  const isLate = farm.phase === "day" && DAY_SECONDS - farm.secondsLeft >= SPECIAL.earlySeconds && !isOrderMet(farm);
  return special && farm.takingSpecial && special.wish === "early" && !special.spoiled && isLate ? { ...farm, special: { ...special, spoiled: true } } : farm;
}

/** Whether the customer's wish came true, with the order full. */
export function isWishMet(farm: Farm): boolean {
  const { special } = farm;
  if (!special) return false;
  return special.wish === "feast" ? farm.crate.feast > 0 : !special.spoiled;
}

function giveGift(farm: Farm, gift: Gift): Farm {
  if (gift.kind === "blueprint") return giveBlueprint(farm, gift.blueprint);
  return { ...farm, seeds: { ...farm.seeds, [gift.seed]: farm.seeds[gift.seed] + gift.count } };
}

/** The van leaves with a special order met: half its worth again, and the gift. */
export function paySpecial(farm: Farm): { readonly farm: Farm; readonly events: readonly GameEvent[] } {
  if (!farm.special || !farm.takingSpecial) return { farm, events: [] };
  const extra = Math.round(DISH_IDS.reduce((sum, dish) => sum + farm.order[dish] * fullPrice(farm, dish), 0) * (SPECIAL.pay - 1));
  const paid = { ...farm, money: farm.money + extra, report: { ...farm.report, earned: farm.report.earned + extra } };
  return { farm: giveGift(paid, farm.special.gift), events: [{ type: "gifted", gift: farm.special.gift, paid: extra }] };
}

/** Every third full order in a row: a raise and a blueprint in turn. A blueprint when there are none left is a raise. */
export function streakReward(farm: Farm): { readonly farm: Farm; readonly raised: boolean } {
  const reward = STREAK_REWARDS[farm.rewards % STREAK_REWARDS.length];
  const [value, random] = nextRandom(farm.random);
  const blueprint = reward === "blueprint" ? newBlueprint(ownedByBoth(farm), value) : undefined;
  const rewarded = { ...farm, rewards: farm.rewards + 1, random };
  if (blueprint) return { farm: giveBlueprint(rewarded, blueprint), raised: false };
  const raises = Math.min(MAX_RAISES, farm.raises + 1);
  return { farm: { ...rewarded, raises }, raised: raises > farm.raises };
}
