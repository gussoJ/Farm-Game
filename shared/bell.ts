import { sendVanOff, vanIsHere, welcomeVan } from "./economy";
import { passNoon } from "./orders";
import { distance, type Farm, type Player, type World } from "./state";
import { BELL_SECONDS, WELL, WELL_REACH } from "./tuning";

/** The van settles the order once, as the day ends. Farms saved under the early van can have it gone sooner. */
export function vanHasLeft({ phase, report }: Pick<Farm, "phase" | "report">): boolean {
  return phase === "day" && report.orderMet !== null;
}

/** The bell is the same vote as the key, cast at the well at any time of day. */
export function canRing({ farm }: World, player: Player): boolean {
  return farm.phase === "day" && player.hp > 0 && distance(player, WELL) <= WELL_REACH;
}

/** Whoever holds interact at the bell rings it on; a full second says they are ready for night. */
function ring(world: World, seconds: number): World {
  const { farm } = world;
  if (!farm.bell) return world;
  const { slot } = farm.bell;
  const player = world.players.find((each) => each.slot === slot);
  if (!player || !canRing(world, player)) return { ...world, farm: { ...farm, bell: null } };
  const held = farm.bell.seconds + seconds;
  if (held < BELL_SECONDS) return { ...world, farm: { ...farm, bell: { slot, seconds: held } } };
  const players = world.players.map((each) => (each.slot === slot ? { ...each, ready: true } : each));
  return { ...world, players, farm: { ...farm, bell: null }, events: [...world.events, { type: "bellRung", slot }] };
}

/** Everyone is ready for night: the van takes what is in the crate, paying if it had not come yet, and the clock ends the day on this same tick. */
function endIfAllReady(world: World): World {
  if (world.farm.phase !== "day" || !world.players.every((player) => player.ready)) return world;
  const settled = sendVanOff(vanIsHere(world.farm) ? world : welcomeVan(world));
  return { ...settled, farm: { ...settled.farm, secondsLeft: 0 } };
}

/** The van stays until the day ends, paying for every dish handed over, and the bell may be rung at any time. */
export function stepDay(world: World, seconds: number): World {
  const farm = passNoon(world.farm);
  return endIfAllReady(ring(farm === world.farm ? world : { ...world, farm }, seconds));
}
