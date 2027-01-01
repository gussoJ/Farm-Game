// What pests drop, rarely: the roll each one makes as it dies, the thing lying on the farm until dawn, and who gets it.
import { type RareId, RARES } from "./looks";
import { pestsOf } from "./nights";
import { nextRandom } from "./random";
import { distance, type DropKind, type Farm, type Find, type GameEvent, nearest, type Point, seatFarm, type Slot, type WeaponLevels, type World } from "./state";
import { PLAYER_SLOTS, RARE_DROP, RARE_WEAR, WOBBLER } from "./tuning";

/** A find that a pest dropped. */
export interface Drop extends Find {
  readonly kind: DropKind;
}
/** In the order they are rolled for. */
const DROP_KINDS = ["wobbler", "ribbonCrate"] as const satisfies readonly DropKind[];
const PER_NIGHT: Readonly<Record<DropKind, number>> = { wobbler: RARE_DROP.perNight, ribbonCrate: RARE_WEAR.perNight };
export const isDropKind = (kind: Find["kind"]): kind is DropKind => kind in PER_NIGHT;
export const isDrop = (find: Find): find is Drop => isDropKind(find.kind);
type Killed = GameEvent & Point & { readonly id: number };

/** Mixed into every roll of a kind, so that no two kinds' rolls have anything to do with each other. */
const SALTS: Readonly<Record<DropKind, number>> = { wobbler: 0x51ab, ribbonCrate: 0x7e3d19 };
/** And one for what is in a crate. */
const THING_SALT = 0x2b9c41;
/** Spreads pests' ids, which follow each other, over all numbers. */
const SPREAD = 0x9e3779b1;

/** The chance of each of a night's `pests`, so that the whole night comes to `perNight` whatever its size. */
export const chanceEach = (perNight: number, pests: number): number => (pests > 0 ? 1 - (1 - perNight) ** (1 / pests) : 0);

/** One pest's roll, from 0 up to 1. The farm's random number is only read, so a drop moves nothing else in the night. */
const rollOf = (random: number, id: number, salt: number): number => nextRandom(random ^ Math.imul(id, SPREAD) ^ salt)[0];

const levelOf = ({ weapons }: { readonly weapons: WeaponLevels }): number => weapons.wobbler ?? 0;
/** Whether another one would still make a seat's better. Pass the farm as that seat sees it. */
export const isWanted = (own: { readonly weapons: WeaponLevels }): boolean => levelOf(own) < WOBBLER.levels.length;
const canBetter = (farm: Farm, slot: Slot): boolean => isWanted(seatFarm(farm, slot));

/** The rare things to wear a seat has not found yet. Pass the farm as that seat sees it. */
const unfound = ({ found = [] }: Pick<Farm, "found">): readonly RareId[] => RARES.filter((id) => !found.includes(id));
const canFind = (farm: Farm, slot: Slot): boolean => unfound(seatFarm(farm, slot)).length > 0;

/** Whether another of this kind may fall. One crate is enough for a night. */
const IS_DUE: Readonly<Record<DropKind, (farm: Farm) => boolean>> = {
  wobbler: (farm) => PLAYER_SLOTS.some((slot) => canBetter(farm, slot)),
  ribbonCrate: (farm) => !farm.finds.some(({ kind }) => kind === "ribbonCrate") && PLAYER_SLOTS.some((slot) => canFind(farm, slot)),
};

/**
 * Every pest that died since the event at `from` rolls once for each kind, whoever or whatever killed it, and may leave it where it
 * died: the weapon first, then a crate.
 */
export function rollDrops(world: World, from: number): World {
  const { farm, events } = world;
  const died = events.slice(from).filter((event): event is Killed => event.type === "killed");
  if (died.length === 0 || farm.phase !== "night" || !farm.tonight) return world;
  const pests = pestsOf(farm.tonight);
  return DROP_KINDS.reduce((before, kind) => {
    const chance = chanceEach(PER_NIGHT[kind], pests);
    const lucky = died.filter(({ id }) => rollOf(farm.random, id, SALTS[kind]) < chance);
    return lucky.reduce((now, pest) => (IS_DUE[kind](now.farm) ? leave(now, kind, pest) : now), before);
  }, world);
}

/** Puts a drop where a pest died. */
export function leave({ farm, events, ...rest }: World, kind: DropKind, { x, z }: Point): World {
  const find: Drop = { id: farm.nextId, kind, crop: "carrot", x, z };
  return { ...rest, farm: { ...farm, finds: [...farm.finds, find], nextId: farm.nextId + 1 }, events: [...events, { type: "rareDropped", drop: kind, x, z }] };
}

/** A seat's own farm with one more of the weapon, and what is said of it. */
function withWeapon(own: Farm, slot: Slot, isLeft: boolean, { x, z }: Drop): readonly [Farm, GameEvent] {
  const level = levelOf(own) + 1;
  return [{ ...own, weapons: { ...own.weapons, wobbler: level } }, { type: "rareFound", slot, drop: "wobbler", level, left: isLeft, x, z }];
}

/** A seat's own farm with what a crate held. That is chosen only now, as evenly as the farm's random number, which is only read, can. */
function withThing(own: Farm, slot: Slot, isLeft: boolean, { id, x, z }: Drop): readonly [Farm, GameEvent] | null {
  const things = unfound(own);
  const thing = things[Math.floor(rollOf(own.random, id, THING_SALT) * things.length)];
  return thing ? [{ ...own, found: [...(own.found ?? []), thing] }, { type: "rareFound", slot, drop: "ribbonCrate", thing, left: isLeft, x, z }] : null;
}

/** Gives a drop to one seat, for good. Whoever has everything a crate can hold opens it for the partner. */
function give(world: World, taker: Slot, drop: Drop, isLeft: boolean): World {
  const { farm, events, ...rest } = world;
  const isWeapon = drop.kind === "wobbler";
  const slot = isWeapon || canFind(farm, taker) ? taker : taker === 0 ? 1 : 0;
  const given = (isWeapon ? withWeapon : withThing)(seatFarm(farm, slot), slot, isLeft, drop);
  if (!given) return world;
  const [own, said] = given;
  return { ...rest, farm: seatFarm({ ...own, finds: farm.finds.filter((each) => each !== drop) }, slot), events: [...events, said] };
}

/** Whether a player has any use for a drop. A crate is opened by anybody. */
const canTake = (farm: Farm, slot: Slot, { kind }: Drop): boolean => kind === "ribbonCrate" || canBetter(farm, slot);

/** Each tick of the night: whoever stands on a drop has it. Someone with the best weapon there is leaves it for the partner. */
export function takeDrops(world: World): World {
  return world.farm.finds.filter(isDrop).reduce((now, drop) => {
    const near = now.players.filter((player) => player.hp > 0 && distance(player, drop) <= RARE_DROP.reach && canTake(now.farm, player.slot, drop));
    const taker = nearest(drop, near);
    return taker ? give(now, taker.slot, drop, false) : now;
  }, world);
}

/**
 * At dawn a drop nobody walked over goes to whoever is nearest to it, of those who can use it: the last pest may have died far off or
 * over the well. A pair that left during the wait after its last fall is not there to be near, so the first seat that can use it has it.
 */
export function shareOutDrops(world: World): World {
  return world.farm.finds.filter(isDrop).reduce((now, drop) => {
    const isHeir = (slot: Slot) => canTake(now.farm, slot, drop);
    const heir = nearest(drop, now.players.filter(({ slot }) => isHeir(slot)))?.slot ?? PLAYER_SLOTS.find(isHeir);
    return heir === undefined ? now : give(now, heir, drop, true);
  }, world);
}
