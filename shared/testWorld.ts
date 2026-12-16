import { stepWorld } from "./simulation";
import { type Farm, newFarm, newPlayer, type Player, type World } from "./state";
import { DAY_SECONDS, TICK_HZ } from "./tuning";

/** Two players in the middle of the first day. Tests change only what they are about. */
export function testWorld(changes: { farm?: Partial<Farm>; one?: Partial<Player>; two?: Partial<Player> } = {}): World {
  return {
    farm: { ...newFarm(1), phase: "day", secondsLeft: DAY_SECONDS, ...changes.farm },
    players: [
      { ...newPlayer(0, "One"), ...changes.one },
      { ...newPlayer(1, "Two"), ...changes.two },
    ],
    shots: [],
    events: [],
  };
}

export function run(start: World, seconds: number): World {
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) now = stepWorld(now, 1 / TICK_HZ);
  return now;
}

export function playerIn(world: World, slot: number): Player {
  const found = world.players.find((player) => player.slot === slot);
  if (!found) throw new Error(`no player ${slot}`);
  return found;
}
