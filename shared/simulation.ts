import { stepCombat } from "./combat";
import { stepKitchen } from "./kitchen";
import { movePlayers } from "./movement";
import { endNight, startDayIfReady, stepClock } from "./phases";
import { stepCrows } from "./crows";
import { applyHazards } from "./hazards";
import { stepWaves } from "./nights";
import { stepSlugs } from "./slugs";
import type { World } from "./state";
import { solidsOf } from "./structures";
import { BOTH_DOWN_CROPS_LOST, PLAYER_SLOTS } from "./tuning";

function stepNight(world: World, seconds: number): World {
  const start = stepWaves({ farm: world.farm, events: [], hazards: [] }, seconds);
  const { farm, events, hazards } = stepCrows(stepSlugs(start, world.players, seconds), seconds);
  return applyHazards({ ...world, farm, events: [...world.events, ...events] }, hazards, seconds);
}

/** Moves the whole farm forward. New events are added to `events`; the caller clears them once sent. */
export function stepWorld(world: World, seconds: number): World {
  const moved = { ...world, players: movePlayers(world.players, seconds, solidsOf(world.farm)) };
  // No solo progress: with one player here they can walk around, but time stands still.
  if (moved.players.length < PLAYER_SLOTS.length) return moved;
  if (moved.farm.phase === "morning") return startDayIfReady(moved);

  const worked = moved.farm.phase === "night" ? stepNight(moved, seconds) : stepKitchen(moved, seconds);
  const fought = stepCombat(worked, seconds);
  if (fought.players.every((player) => player.hp === 0)) return endNight(fought, BOTH_DOWN_CROPS_LOST);
  return stepClock(fought, seconds);
}
