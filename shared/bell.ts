import { isOrderMet, sendVanOff, vanArrives, vanIsHere, welcomeVan } from "./economy";
import { distance, type Farm, type Player, type World } from "./state";
import { BELL_SECONDS, DAY_SECONDS, VAN_EARLY_SECONDS, WELL, WELL_REACH } from "./tuning";

/** The van settles the order once. After that it is gone for the day. */
export function vanHasLeft({ phase, report }: Pick<Farm, "phase" | "report">): boolean {
  return phase === "day" && report.orderMet !== null;
}

/** Once the van has left, there is nothing to wait for, so either player can ring for dusk. */
export function canRing({ farm }: World, player: Player): boolean {
  return vanHasLeft(farm) && player.hp > 0 && distance(player, WELL) <= WELL_REACH;
}

/** Whoever holds interact at the bell rings it on; a full second starts dusk. */
function ring(world: World, seconds: number): World {
  const { farm } = world;
  if (!farm.bell) return world;
  const { slot } = farm.bell;
  const player = world.players.find((each) => each.slot === slot);
  if (!player || !canRing(world, player)) return { ...world, farm: { ...farm, bell: null } };
  const held = farm.bell.seconds + seconds;
  if (held < BELL_SECONDS) return { ...world, farm: { ...farm, bell: { slot, seconds: held } } };
  // No time left: the clock ends the day on this same tick.
  return { ...world, farm: { ...farm, bell: null, secondsLeft: 0 }, events: [...world.events, { type: "bellRung", slot }] };
}

/** A full order before the van's usual time calls it: it comes a few seconds later, pays in full and tips as usual. */
function callVan(world: World): World {
  const { farm } = world;
  // Whole seconds, like every other count in the report.
  const comes = Math.ceil(DAY_SECONDS - farm.secondsLeft + VAN_EARLY_SECONDS);
  if (farm.phase !== "day" || vanIsHere(farm) || comes >= vanArrives(farm) || !isOrderMet(farm)) return world;
  return { ...world, farm: { ...farm, report: { ...farm.report, vanComes: comes } } };
}

/** Everyone is ready for night: the van takes what is in the crate, paying if it had not come yet, and the clock ends the day on this same tick. */
function endIfAllReady(world: World): World {
  if (world.farm.phase !== "day" || !world.players.every((player) => player.ready)) return world;
  const settled = sendVanOff(vanIsHere(world.farm) ? world : welcomeVan(world));
  return { ...settled, farm: { ...settled.farm, secondsLeft: 0 } };
}

/** The van leaves as soon as the whole order is in the crate, and the bell may be rung. */
export function stepDay(world: World, seconds: number): World {
  const { farm } = world;
  const isDone = vanIsHere(farm) && !vanHasLeft(farm) && isOrderMet(farm);
  return endIfAllReady(ring(isDone ? sendVanOff(world) : callVan(world), seconds));
}
