import type { MoveInput, PlayerState } from "./protocol";
import { FARM_HALF_SIZE, PLAYER_SPEED } from "./tuning";

function clampToFarm(value: number): number {
  return Math.min(FARM_HALF_SIZE, Math.max(-FARM_HALF_SIZE, value));
}

/** Moves a player for `seconds`. Returns the same object if the position did not change. */
export function stepPlayer(player: PlayerState, input: MoveInput, seconds: number): PlayerState {
  const length = Math.hypot(input.x, input.z);
  if (length === 0) return player;
  const distance = (PLAYER_SPEED * seconds) / length;
  const x = clampToFarm(player.x + input.x * distance);
  const z = clampToFarm(player.z + input.z * distance);
  return x === player.x && z === player.z ? player : { ...player, x, z };
}
