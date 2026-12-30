import { bleedOut, settleHits } from "./hits";
import { flyShots } from "./shots";
import { bodyIn } from "./skills";
import { bodyOfSeat, distance, type Farm, type GameEvent, mapChanged, type Player, seatFarm, type World } from "./state";
import { stepRepairs } from "./structures";
import { GEAR_EFFECTS, REVIVE_REACH, REVIVE_SECONDS, REVIVED_HP, SKILLS, TICK_HZ } from "./tuning";
import { fireTurrets } from "./turrets";
import { pullTriggers } from "./weapons";
import { wears } from "./workshop";

/** Seconds a helper must hold E to get a partner up: fewer with the medic belt or Lend a hand, and with both the shorter counts. Pass the helper's `seatFarm`. */
export function reviveTime(seat: Pick<Farm, "outfit" | "skills">): number {
  const usual = bodyIn(seat).knacks.lendAHand ? SKILLS.knacks.lendAHand.seconds : REVIVE_SECONDS;
  return wears(seat, "medic") ? Math.min(usual, GEAR_EFFECTS.medic.seconds) : usual;
}

function revive(world: World, seconds: number): World {
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player): Player => {
    if (player.hp > 0) return player;
    const helper = world.players.find((other) => other !== player && other.reviving && other.hp > 0 && distance(other, player) <= REVIVE_REACH);
    if (!helper) return player.revive === 0 ? player : { ...player, revive: 0 };
    const helpers = seatFarm(world.farm, helper.slot);
    const progress = player.revive + seconds;
    if (progress < reviveTime(helpers)) return { ...player, revive: progress };
    events.push({ type: "revived", slot: player.slot });
    const extra = wears(helpers, "medic") ? GEAR_EFFECTS.medic.extraHp : 0;
    const safe = bodyIn(helpers).knacks.lendAHand ? SKILLS.knacks.lendAHand.safeSeconds * TICK_HZ : player.safe;
    return { ...player, revive: 0, safe, hp: Math.min(REVIVED_HP + extra, bodyOfSeat(world.farm, player.slot).hp) };
  });
  return players === world.players ? world : { ...world, players, events: [...world.events, ...events] };
}

export function stepCombat(world: World, seconds: number): World {
  const bled = bleedOut(settleHits(world.farm, seconds), seconds);
  const settled = { ...world, farm: bled.farm, events: bled.events.length > 0 ? [...world.events, ...bled.events] : world.events };
  const shot = flyShots(fireTurrets(pullTriggers(settled, seconds), seconds), seconds);
  return stepRepairs(revive(shot, seconds), seconds);
}
