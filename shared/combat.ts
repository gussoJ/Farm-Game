import { flyShots } from "./shots";
import { distance, type GameEvent, mapChanged, type Player, type World } from "./state";
import { stepRepairs } from "./structures";
import { PLAYER_MAX_HP, REVIVE_REACH, REVIVE_SECONDS, REVIVED_HP, SLUG } from "./tuning";
import { fireTurrets, pullTriggers } from "./weapons";

function bite(world: World, seconds: number): World {
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    if (player.hp === 0 || player.roll > 0) return player;
    const biting = world.farm.slugs.filter((slug) => !slug.full && distance(slug, player) <= SLUG.radius).length;
    if (biting === 0) return player;
    const hp = Math.max(0, player.hp - biting * SLUG.biteDamage * seconds);
    if (hp > 0) return { ...player, hp };
    events.push({ type: "downed", slot: player.slot });
    return { ...player, hp, firing: false, tapped: false, reviving: false, chopping: null, repairing: null };
  });
  return players === world.players ? world : { ...world, players, events: [...world.events, ...events] };
}

function revive(world: World, seconds: number): World {
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player): Player => {
    if (player.hp > 0) return player;
    const helped = world.players.some(
      (other) => other !== player && other.reviving && other.hp > 0 && distance(other, player) <= REVIVE_REACH,
    );
    if (!helped) return player.revive === 0 ? player : { ...player, revive: 0 };
    const progress = player.revive + seconds;
    if (progress < REVIVE_SECONDS) return { ...player, revive: progress };
    events.push({ type: "revived", slot: player.slot });
    return { ...player, revive: 0, hp: Math.min(REVIVED_HP, PLAYER_MAX_HP) };
  });
  return players === world.players ? world : { ...world, players, events: [...world.events, ...events] };
}

export function stepCombat(world: World, seconds: number): World {
  const shot = flyShots(fireTurrets(pullTriggers(world, seconds), seconds), seconds);
  return stepRepairs(revive(bite(shot, seconds), seconds), seconds);
}
