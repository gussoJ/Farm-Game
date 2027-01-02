// Mushrooms in a pocket: found and taken along, thrown to a partner, picked up by walking over them, and eaten when needed.
import { along } from "./enemies";
import { isInside } from "./movement";
import { bodyIn } from "./skills";
import { distance, type Farm, type Find, nearest, type Player, type Point, seatFarm, type World } from "./state";
import { solidsOf } from "./structures";
import { FINDS, MUSHROOMS, PLAYER_RADIUS } from "./tuning";
import { isOpen } from "./world";

/** A mushroom somebody threw. Its `lands` is what sets it apart from one that grew by the fence. */
interface Thrown extends Find {
  readonly lands: number;
}
export const isThrown = (find: Find): find is Thrown => find.lands !== undefined;

/** Whether it was thrown less than `seconds` ago. The clock starts anew with each phase, so a time before the throw counts as long after it. */
const isFresh = ({ lands }: Find, secondsLeft: number, seconds: number): boolean => lands !== undefined && secondsLeft > lands + MUSHROOMS.seconds - seconds && secondsLeft <= lands + MUSHROOMS.seconds;

/** Whether it is still in the air. */
export const isAloft = (find: Find, secondsLeft: number): boolean => isFresh(find, secondsLeft, MUSHROOMS.seconds);

export const hasRoom = ({ pocket }: Pick<Farm, "pocket">): boolean => pocket < MUSHROOMS.most;

/** Whether E would do anything with a mushroom that lies here: eat it, or take it along. The farm is this player's seat's. */
export const canUse = (farm: Farm, { hp }: Player): boolean => hp < bodyIn(farm).hp || hasRoom(farm);

/** Whether to eat one that is carried. Only when all of it heals: E does much else, and a press meant for a wall must not waste one. */
export const isHungry = (farm: Farm, { hp }: Player): boolean => farm.pocket > 0 && hp > 0 && bodyIn(farm).hp - hp >= FINDS.heal;

/** Eats one mushroom that was at `from`. */
export function eat(world: World, player: Player, { x, z }: Point): World {
  const { hp } = bodyIn(world.farm);
  const players = world.players.map((each) => (each.slot === player.slot ? { ...each, hp: Math.min(hp, each.hp + FINDS.heal) } : each));
  return { ...world, players, events: [...world.events, { type: "found", slot: player.slot, kind: "mushrooms", x, z }] };
}

/** E with one in the pocket. */
export function eatCarried(world: World, player: Player): World {
  return eat({ ...world, farm: { ...world.farm, pocket: world.farm.pocket - 1 } }, player, player);
}

/** Puts a mushroom that lay on the farm into this player's pocket. The farm is their seat's. */
export function pocketOne(world: World, player: Player, find: Find): World {
  const { farm } = world;
  const finds = farm.finds.filter((each) => each !== find);
  return { ...world, farm: { ...farm, finds, pocket: farm.pocket + 1 }, events: [...world.events, { type: "pocketed", slot: player.slot, x: find.x, z: find.z }] };
}

/** Where a throw along `angle` comes down: where it was pointed or as far as it goes, over walls and all, and always where someone can walk. */
export function landingSpot(farm: Farm, from: Point, angle: number, wanted: number = MUSHROOMS.meters): Point {
  const solids = solidsOf(farm);
  const isFree = (spot: Point) => isOpen(spot, farm.land) && !solids.some((box) => isInside(spot, box, PLAYER_RADIUS));
  const meters = Math.min(MUSHROOMS.meters, Math.max(MUSHROOMS.least, wanted));
  const spots = Array.from({ length: Math.floor(meters / MUSHROOMS.shorter) }, (_, step) => along(from, angle, meters - step * MUSHROOMS.shorter));
  return spots.find(isFree) ?? { x: from.x, z: from.z };
}

export function toss(world: World, player: Player, { angle, distance: wanted }: { readonly angle: number; readonly distance: number }): World {
  const { farm } = world;
  if (farm.pocket === 0) return world;
  const { x, z } = player;
  const to = landingSpot(farm, player, angle, wanted);
  const find: Find = { id: farm.nextId, kind: "mushrooms", crop: "carrot", ...to, lands: farm.secondsLeft - MUSHROOMS.seconds, by: player.slot };
  return {
    ...world,
    farm: { ...farm, pocket: farm.pocket - 1, finds: [...farm.finds, find], nextId: farm.nextId + 1 },
    events: [...world.events, { type: "tossed", slot: player.slot, x, z, to }],
  };
}

/** Each tick: whoever walks over a thrown mushroom has it, if there is room in their pocket, but its thrower not at once. */
export function catchThrown(world: World): World {
  return world.farm.finds.filter(isThrown).reduce((now, find) => {
    if (isAloft(find, now.farm.secondsLeft)) return now;
    const isJustThrown = isFresh(find, now.farm.secondsLeft, MUSHROOMS.notBackFor);
    const near = now.players.filter((player) => player.hp > 0 && !(isJustThrown && player.slot === find.by) &&distance(player, find) <= MUSHROOMS.reach && hasRoom(seatFarm(now.farm, player.slot)));
    const taker = nearest(find, near);
    if (!taker) return now;
    const taken = pocketOne({ ...now, farm: seatFarm(now.farm, taker.slot) }, taker, find);
    return { ...taken, farm: seatFarm(taken.farm, taker.slot) };
  }, world);
}
