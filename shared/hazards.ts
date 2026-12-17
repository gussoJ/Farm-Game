import { distance, type GameEvent, type Hazard, mapChanged, type Player, type World } from "./state";
import { PLAYER_RADIUS } from "./tuning";

/** Seconds a lunge or a dive takes to pass over someone standing still: about 2 m at about 9 m/s. */
const PASSING_SECONDS = 0.22;

/**
 * Hurts every player standing in a hazard this tick, unless they are rolling.
 * shortcut: spreads an attack's damage over the ticks it takes to pass over a player, as there is no hit protection on players yet, and emits `hurt` every such tick; p1-player replaces this with lag-compensated full hits.
 */
export function applyHazards(world: World, hazards: readonly Hazard[], seconds: number): World {
  if (hazards.length === 0) return world;
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player): Player => {
    if (player.hp === 0 || player.roll > 0) return player;
    const touching = hazards.filter((hazard) => distance(hazard, player) <= hazard.radius + PLAYER_RADIUS);
    if (touching.length === 0) return player;
    const damage = touching.reduce((sum, hazard) => sum + (hazard.damage * seconds) / PASSING_SECONDS, 0);
    const hp = Math.max(0, player.hp - damage);
    const [first] = touching;
    if (first) events.push({ type: "hurt", slot: player.slot, by: first.by, damage, angle: first.angle });
    if (hp > 0) return { ...player, hp };
    events.push({ type: "downed", slot: player.slot });
    return { ...player, hp, firing: false, tapped: false, reviving: false, chopping: null, repairing: null };
  });
  return players === world.players ? world : { ...world, players, events: [...world.events, ...events] };
}
