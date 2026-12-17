import { stepWorld } from "./simulation";
import { type Crow, EMPTY_TILE, type Farm, newFarm, newPlayer, type Player, type Slug, type Structure, type World } from "./state";
import { CROW, DAY_SECONDS, NIGHT_SECONDS, SLUG, TICK_HZ, WALL } from "./tuning";

/** A farm with nothing planted, so tests only meet the crops they put there. */
export function bareFarm(): Farm {
  const farm = newFarm(1);
  return { ...farm, tiles: farm.tiles.map(() => EMPTY_TILE) };
}

/** Two players in the middle of the first day. Tests change only what they are about. */
export function testWorld(changes: { farm?: Partial<Farm>; one?: Partial<Player>; two?: Partial<Player> } = {}): World {
  return {
    farm: { ...bareFarm(), phase: "day", secondsLeft: DAY_SECONDS, ...changes.farm },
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

/** The middle of a night that brings nobody by itself. */
export const QUIET_NIGHT = { phase: "night", secondsLeft: NIGHT_SECONDS, slugsToCome: 0, crowsToCome: 0 } as const;

export function aSlug(changes: Partial<Slug> = {}): Slug {
  return { id: 1, x: 0, z: 0, hp: SLUG.hp, maxHp: SLUG.hp, act: "crawl", since: 0, angle: 0, temper: "greedy", likes: "carrot", meal: 0, foe: null, full: false, slowed: 0, ...changes };
}

export function aCrow(changes: Partial<Crow> = {}): Crow {
  return { id: 2, x: 0, z: 0, hp: CROW.hp, height: CROW.height, act: "arrive", since: 0, angle: 0, target: null, loot: null, scares: 0, full: false, slowed: 0, ...changes };
}

export function aStructure(changes: Partial<Structure> = {}): Structure {
  return { id: 3, kind: "wall", square: 0, hp: WALL.hp, cooldown: 0, ...changes };
}
