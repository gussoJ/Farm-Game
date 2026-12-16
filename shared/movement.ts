import { mapChanged, type MoveInput, type Player, type Point } from "./state";
import { DOWNED_SPEED, FARM_HALF_SIZE, OBSTACLES, PLAYER_RADIUS, PLAYER_SPEED } from "./tuning";

function clampToFarm(value: number): number {
  return Math.min(FARM_HALF_SIZE, Math.max(-FARM_HALF_SIZE, value));
}

function isBlocked(x: number, z: number): boolean {
  return OBSTACLES.some(
    (box) =>
      Math.abs(x - box.x) < box.halfWidth + PLAYER_RADIUS && Math.abs(z - box.z) < box.halfDepth + PLAYER_RADIUS,
  );
}

/**
 * Where a walk of `seconds` ends. Used by the server and by the client's prediction, so both agree.
 * Each axis is tried alone, which lets a player slide along a wall.
 */
export function walk(from: Point, input: MoveInput, speed: number, seconds: number): Point {
  const length = Math.hypot(input.x, input.z);
  if (length === 0) return from;
  const step = (speed * seconds) / length;
  // Someone already inside an obstacle may always walk out.
  const trapped = isBlocked(from.x, from.z);
  const wantedX = clampToFarm(from.x + input.x * step);
  const x = trapped || !isBlocked(wantedX, from.z) ? wantedX : from.x;
  const wantedZ = clampToFarm(from.z + input.z * step);
  const z = trapped || !isBlocked(x, wantedZ) ? wantedZ : from.z;
  return { x, z };
}

export function walkingSpeed(hp: number): number {
  return hp > 0 ? PLAYER_SPEED : DOWNED_SPEED;
}

export function movePlayers(players: readonly Player[], seconds: number): readonly Player[] {
  return mapChanged(players, (player) => {
    if (player.input.x === 0 && player.input.z === 0) return player;
    const { x, z } = walk(player, player.input, walkingSpeed(player.hp), seconds);
    return { ...player, x, z, moveTicks: player.moveTicks + 1 };
  });
}
