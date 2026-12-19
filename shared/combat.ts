import { settleHits } from "./hits";
import { flyShots } from "./shots";
import { distance, type GameEvent, mapChanged, type Player, type World } from "./state";
import { stepRepairs } from "./structures";
import { PLAYER_MAX_HP, REVIVE_REACH, REVIVE_SECONDS, REVIVED_HP } from "./tuning";
import { fireTurrets, pullTriggers } from "./weapons";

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
  const settled = { ...world, farm: settleHits(world.farm, seconds) };
  const shot = flyShots(fireTurrets(pullTriggers(settled, seconds), seconds), seconds);
  return stepRepairs(revive(shot, seconds), seconds);
}
