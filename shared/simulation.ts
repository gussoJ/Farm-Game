import { stepCombat } from "./combat";
import { movePlayers } from "./movement";
import { endNight, startDayIfReady, stepClock } from "./phases";
import { stepSlugs } from "./slugs";
import type { World } from "./state";
import { BOTH_DOWN_CROPS_LOST, PLAYER_SLOTS } from "./tuning";

function stepNight(world: World, seconds: number): World {
  const { farm, events } = stepSlugs(world.farm, world.players, seconds);
  return { ...world, farm, events: [...world.events, ...events] };
}

/** Moves the whole farm forward. New events are added to `events`; the caller clears them once sent. */
export function stepWorld(world: World, seconds: number): World {
  const moved = { ...world, players: movePlayers(world.players, seconds) };
  // No solo progress: with one player here they can walk around, but time stands still.
  if (moved.players.length < PLAYER_SLOTS.length) return moved;
  if (moved.farm.phase === "morning") return startDayIfReady(moved);

  const fought = stepCombat(moved.farm.phase === "night" ? stepNight(moved, seconds) : moved, seconds);
  if (fought.players.every((player) => player.hp === 0)) return endNight(fought, BOTH_DOWN_CROPS_LOST);
  return stepClock(fought, seconds);
}
