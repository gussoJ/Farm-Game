import { isSafe } from "./movement";
import { distance, type Farm, type GameEvent, type Hazard, mapChanged, type Moment, type Player, type Point, type Slot, type World } from "./state";
import { HIT, LAG, PLAYER_RADIUS } from "./tuning";

/**
 * Players see enemies a moment late. So a player's shots are judged against where enemies were on that player's screen,
 * and an enemy's attack is judged against the player that much later, so a dodge that was in time on their screen counts.
 */

/** Which moment of `past` a player's screen shows now. */
export function lagTicks({ lag }: Pick<Player, "lag">): number {
  return Math.min(LAG.most, Math.max(0, Math.ceil(lag - 1e-9)));
}

function placesOf({ slugs, crows }: Farm): Moment["enemies"] {
  return [...slugs, ...crows].map(({ id, x, z }) => ({ id, x, z }));
}

/** Where `slot` sees each enemy right now. Enemies without a past are where they are. */
export function enemiesSeenBy(world: World, slot: Slot | null): ReadonlyMap<number, Point> {
  const player = world.players.find((each) => each.slot === slot);
  const moment = player && world.past?.[lagTicks(player)];
  return new Map((moment?.enemies ?? placesOf(world.farm)).map(({ id, x, z }) => [id, { x, z }]));
}

/** Takes a measurement of how late a player sees things. `tick` is the step this message will be applied in. */
export function noteSeen(world: World, slot: Slot, seen: number | undefined, tick: number): World {
  if (seen === undefined) return world;
  const sample = Math.min(LAG.most, Math.max(0, tick - seen));
  const players = mapChanged(world.players, (player) => {
    if (player.slot !== slot) return player;
    // Jitter makes single measurements too low, so a large one is believed at once and forgotten slowly.
    const lagWanted = sample >= player.lagWanted ? sample : player.lagWanted - LAG.forget * (player.lagWanted - sample);
    return lagWanted === player.lagWanted ? player : { ...player, lagWanted };
  });
  return players === world.players ? world : { ...world, players };
}

function hurt(player: Player, hazard: Hazard): Player {
  const hp = Math.max(0, player.hp - hazard.damage);
  const knock = { x: Math.cos(hazard.angle) * HIT.knock, z: Math.sin(hazard.angle) * HIT.knock };
  const hurtPlayer = { ...player, hp, knock, safe: HIT.safeTicks };
  return hp > 0 ? hurtPlayer : { ...hurtPlayer, firing: false, tapped: false, reviving: false, chopping: null, repairing: null };
}

/**
 * Call once every tick of the night, after enemies have moved, with the places that hurt in this tick (often none).
 * Remembers the tick, and hurts each player with the hazards of the tick their screen shows now.
 */
export function hurtPlayers(world: World, hazards: readonly Hazard[]): World {
  const past = [{ enemies: placesOf(world.farm), hazards }, ...(world.past ?? [])].slice(0, LAG.most + 1);
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    if (isSafe(player)) return player;
    const hazard = past[lagTicks(player)]?.hazards.find((each) => distance(each, player) <= each.radius + PLAYER_RADIUS);
    if (!hazard) return player;
    const { slot, x, z } = player;
    const after = hurt(player, hazard);
    events.push({ type: "hurt", slot, by: hazard.by, damage: hazard.damage, angle: hazard.angle, x, z });
    if (after.hp === 0) events.push({ type: "downed", slot });
    return after;
  });
  return { ...world, past, players, events: events.length > 0 ? [...world.events, ...events] : world.events };
}
