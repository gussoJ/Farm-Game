// What pests drop, rarely: the roll each one makes as it dies, the thing lying on the farm until dawn, and who gets it.
import { pestsOf } from "./nights";
import { nextRandom } from "./random";
import { distance, type DropKind, type Farm, type Find, type GameEvent, nearest, type Point, seatFarm, type Slot, type WeaponLevels, type World } from "./state";
import { PLAYER_SLOTS, RARE_DROP, WOBBLER } from "./tuning";

/** A find that a pest dropped. */
export interface Drop extends Find {
  readonly kind: DropKind;
}
export const isDropKind = (kind: Find["kind"]): kind is DropKind => kind === "wobbler";
export const isDrop = (find: Find): find is Drop => isDropKind(find.kind);
type Killed = GameEvent & Point & { readonly id: number };

/** Mixed into every roll for the weapon. A second kind of drop needs a number of its own here, so the two rolls have nothing to do with each other. */
const WOBBLER_SALT = 0x51ab;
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

/** Every pest that died since the event at `from` rolls once, whoever or whatever killed it, and may leave the weapon where it died. */
export function rollDrops(world: World, from: number): World {
  const { farm, events } = world;
  const died = events.slice(from).filter((event): event is Killed => event.type === "killed");
  if (died.length === 0 || farm.phase !== "night" || !farm.tonight || !PLAYER_SLOTS.some((slot) => canBetter(farm, slot))) return world;
  const chance = chanceEach(RARE_DROP.perNight, pestsOf(farm.tonight));
  return died.filter(({ id }) => rollOf(farm.random, id, WOBBLER_SALT) < chance).reduce((now, pest) => leave(now, "wobbler", pest), world);
}

/** Puts a drop where a pest died. */
export function leave({ farm, events, ...rest }: World, kind: DropKind, { x, z }: Point): World {
  const find: Drop = { id: farm.nextId, kind, crop: "carrot", x, z };
  return { ...rest, farm: { ...farm, finds: [...farm.finds, find], nextId: farm.nextId + 1 }, events: [...events, { type: "rareDropped", drop: kind, x, z }] };
}

/** Gives a drop to one seat, for good: its first one, or a level more. */
function give({ farm, events, ...rest }: World, slot: Slot, drop: Drop, isLeft: boolean): World {
  const own = seatFarm(farm, slot);
  const level = levelOf(own) + 1;
  const finds = farm.finds.filter((each) => each !== drop);
  const said: GameEvent = { type: "rareFound", slot, drop: drop.kind, level, left: isLeft, x: drop.x, z: drop.z };
  return { ...rest, farm: seatFarm({ ...own, weapons: { ...own.weapons, wobbler: level }, finds }, slot), events: [...events, said] };
}

/** Each tick of the night: whoever stands on a drop has it. Someone with the best there is leaves it for the partner. */
export function takeDrops(world: World): World {
  return world.farm.finds.filter(isDrop).reduce((now, drop) => {
    const near = now.players.filter((player) => player.hp > 0 && distance(player, drop) <= RARE_DROP.reach && canBetter(now.farm, player.slot));
    const taker = nearest(drop, near);
    return taker ? give(now, taker.slot, drop, false) : now;
  }, world);
}

/** At dawn a drop nobody walked over goes to whoever is nearest to it, of those it still betters: the last pest may have died far off or over the well. */
export function shareOutDrops(world: World): World {
  return world.farm.finds.filter(isDrop).reduce((now, drop) => {
    const heir = nearest(drop, now.players.filter(({ slot }) => canBetter(now.farm, slot)));
    return heir ? give(now, heir.slot, drop, true) : now;
  }, world);
}
