import { bleedOut, settleHits } from "./hits";
import { flyShots } from "./shots";
import { bodyOfSeat, distance, type Farm, type GameEvent, mapChanged, type Player, seatFarm, type Slot, type World } from "./state";
import { stepRepairs } from "./structures";
import { GEAR_EFFECTS, REVIVE_REACH, REVIVE_SECONDS, REVIVED_HP } from "./tuning";
import { fireTurrets } from "./turrets";
import { pullTriggers } from "./weapons";
import { wears } from "./workshop";

const isMedic = (farm: Farm, helper: Slot): boolean => wears(seatFarm(farm, helper), "medic");

/** Seconds a helper must hold E to get a partner up: fewer with the medic belt. Pass the helper's `seatFarm`. */
export const reviveTime = (seat: Pick<Farm, "outfit">): number => (wears(seat, "medic") ? GEAR_EFFECTS.medic.seconds : REVIVE_SECONDS);

function revive(world: World, seconds: number): World {
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player): Player => {
    if (player.hp > 0) return player;
    const helper = world.players.find((other) => other !== player && other.reviving && other.hp > 0 && distance(other, player) <= REVIVE_REACH);
    if (!helper) return player.revive === 0 ? player : { ...player, revive: 0 };
    const progress = player.revive + seconds;
    if (progress < reviveTime(seatFarm(world.farm, helper.slot))) return { ...player, revive: progress };
    events.push({ type: "revived", slot: player.slot });
    const extra = isMedic(world.farm, helper.slot) ? GEAR_EFFECTS.medic.extraHp : 0;
    return { ...player, revive: 0, hp: Math.min(REVIVED_HP + extra, bodyOfSeat(world.farm, player.slot).hp) };
  });
  return players === world.players ? world : { ...world, players, events: [...world.events, ...events] };
}

export function stepCombat(world: World, seconds: number): World {
  const bled = bleedOut(settleHits(world.farm, seconds), seconds);
  const settled = { ...world, farm: bled.farm, events: bled.events.length > 0 ? [...world.events, ...bled.events] : world.events };
  const shot = flyShots(fireTurrets(pullTriggers(settled, seconds), seconds), seconds);
  return stepRepairs(revive(shot, seconds), seconds);
}
