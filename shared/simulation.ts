import { stepBeetles } from "./beetles";
import { stepBloated } from "./bloated";
import { stepHarvesters } from "./harvesters";
import { stepMoles } from "./moles";
import { catchThrown } from "./mushrooms";
import { stepLobs } from "./lobs";
import { stepSpitters } from "./spitters";
import { stepDay } from "./bell";
import { stepCombat } from "./combat";
import { touchPests } from "./contact";
import { stepPickers } from "./harvest";
import { stepKitchen } from "./kitchen";
import { moveAll } from "./movement";
import { lastFall, stepLastFall } from "./lastFall";
import { startDayIfReady, stepClock } from "./phases";
import { stepCrows } from "./crows";
import { stepWaves } from "./nights";
import { hurtPlayers } from "./past";
import { stepPlants } from "./plants";
import { rollDrops, takeDrops } from "./rare";
import { stepSlugs } from "./slugs";
import type { World } from "./state";
import { solidsOf } from "./structures";
import { PLAYER_SLOTS } from "./tuning";

function stepNight(before: World, seconds: number): World {
  const world = touchPests(before);
  const start = stepWaves({ farm: world.farm, events: [], hazards: [] }, seconds);
  const ground = stepSpitters(stepBeetles(stepSlugs(start, world.players, seconds), world.players, seconds), world.players, seconds);
  const lone = stepBloated(stepHarvesters(stepMoles(ground, world.players, seconds), world.players, seconds), world.players, seconds);
  const thrown = stepLobs(lone, seconds);
  const { farm, events, hazards } = stepCrows(thrown, seconds);
  return hurtPlayers({ ...world, farm, events: [...world.events, ...events] }, hazards);
}

/** Moves the whole farm forward. New events are added to `events`; the caller clears them once sent. */
export function stepWorld(world: World, seconds: number): World {
  const moved = moveAll(world, seconds, solidsOf(world.farm));
  // Decided already, so it ends for whoever is still here.
  if (moved.lastFall !== undefined) return stepLastFall(moved, seconds);
  // No solo progress: with one player here they can walk around, but time stands still.
  if (moved.players.length < PLAYER_SLOTS.length) return moved;
  if (moved.farm.phase === "morning") return startDayIfReady(moved);

  const isNight = moved.farm.phase === "night";
  const worked = isNight ? stepNight(moved, seconds) : stepDay(stepKitchen(moved, seconds), seconds);
  const struck = catchThrown(stepPlants(stepPickers(stepCombat(worked, seconds), seconds), seconds));
  // A drop lies there for a tick before anyone can have it, so it is always seen to fall.
  const fought = isNight ? rollDrops(takeDrops(struck), world.events.length) : struck;
  if (fought.players.every((player) => player.hp === 0)) return lastFall(fought);
  return stepClock(fought, seconds);
}
