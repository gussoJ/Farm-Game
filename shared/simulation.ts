import { stepBeetles } from "./beetles";
import { stepLobs } from "./lobs";
import { stepSpitters } from "./spitters";
import { stepDay } from "./bell";
import { stepCombat } from "./combat";
import { stepPickers } from "./harvest";
import { stepKitchen } from "./kitchen";
import { moveAll } from "./movement";
import { lastFall, stepLastFall } from "./lastFall";
import { startDayIfReady, stepClock } from "./phases";
import { stepCrows } from "./crows";
import { stepWaves } from "./nights";
import { hurtPlayers } from "./past";
import { stepPlants } from "./plants";
import { stepSlugs } from "./slugs";
import type { World } from "./state";
import { solidsOf } from "./structures";
import { PLAYER_SLOTS } from "./tuning";

function stepNight(world: World, seconds: number): World {
  const start = stepWaves({ farm: world.farm, events: [], hazards: [] }, seconds);
  const ground = stepSpitters(stepBeetles(stepSlugs(start, world.players, seconds), world.players, seconds), world.players, seconds);
  const thrown = stepLobs(ground, seconds);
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

  const worked = moved.farm.phase === "night" ? stepNight(moved, seconds) : stepDay(stepKitchen(moved, seconds), seconds);
  const fought = stepPlants(stepPickers(stepCombat(worked, seconds), seconds), seconds);
  if (fought.players.every((player) => player.hp === 0)) return lastFall(fought);
  return stepClock(fought, seconds);
}
