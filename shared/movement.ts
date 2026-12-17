import { clampToOpen } from "./world";
import { mapChanged, type MoveInput, type Player, type Point } from "./state";
import { CONTACT_GAP, DOWNED_SPEED, FARM_HALF_SIZE, OBSTACLES, PLAYER_RADIUS, PLAYER_SPEED, ROLL } from "./tuning";

/** Something solid, as a box around a middle point. */
export interface Box extends Point {
  readonly halfWidth: number;
  readonly halfDepth: number;
}

/** A numbered move, as sent by the client. */
type Move = MoveInput & { readonly seq: number };

const STANDING: MoveInput = { x: 0, z: 0 };

export function clampToFarm(value: number): number {
  return Math.min(FARM_HALF_SIZE, Math.max(-FARM_HALF_SIZE, value));
}

/** True if a point is in a box, or closer to it than `margin`. */
export function isInside({ x, z }: Point, box: Box, margin: number): boolean {
  return Math.abs(x - box.x) < box.halfWidth + margin && Math.abs(z - box.z) < box.halfDepth + margin;
}

/**
 * Where a walk of `seconds` ends. Used by the server and by the client's prediction, so both agree.
 * It stops exactly where it touches something, so many short steps end in the same place as one long step.
 * Each axis is tried alone, which lets a player slide along a wall.
 */
export function walk(from: Point, input: MoveInput, speed: number, seconds: number, solids: readonly Box[] = OBSTACLES): Point {
  const length = Math.hypot(input.x, input.z);
  if (length === 0) return from;
  const step = (speed * seconds) / length;
  const wanted = clampToOpen({ x: from.x + input.x * step, z: from.z + input.z * step });
  // Someone already inside something may always walk out.
  if (solids.some((box) => isInside(from, box, PLAYER_RADIUS))) return wanted;
  const gap = PLAYER_RADIUS + CONTACT_GAP;
  const x = solids.reduce((reached, box) => {
    if (!isInside({ x: reached, z: from.z }, box, PLAYER_RADIUS)) return reached;
    return box.x + Math.sign(from.x - box.x) * (box.halfWidth + gap);
  }, wanted.x);
  const z = solids.reduce((reached, box) => {
    if (!isInside({ x, z: reached }, box, PLAYER_RADIUS)) return reached;
    return box.z + Math.sign(from.z - box.z) * (box.halfDepth + gap);
  }, wanted.z);
  return { x, z };
}

export function walkingSpeed(hp: number): number {
  return hp > 0 ? PLAYER_SPEED : DOWNED_SPEED;
}

/** Starts a move at once, or right after the roll that is still going on. */
export function startMove(player: Player, { seq, x, z }: Move): Player {
  if (player.roll > 0) return { ...player, queued: [{ seq, x, z, roll: false, sprint: player.sprinting }] };
  return { ...player, input: { x, z }, moveSeq: seq, moveTicks: 0, queued: [] };
}

export function canRoll({ hp, roll, stamina }: Player): boolean {
  return hp > 0 && roll === 0 && stamina >= ROLL.cost - ROLL.leniency;
}

/** A roll is a move with its own number, speed and length. */
export function startRoll(player: Player, move: Move): Player {
  return { ...startMove(player, move), roll: ROLL.ticks, stamina: Math.max(0, player.stamina - ROLL.cost) };
}

/** The way a player rolls: where they walk, or if they stand still, the closest of the eight ways they can walk. */
export function rollDirection(walking: MoveInput, facing: number): MoveInput {
  if (walking.x !== 0 || walking.z !== 0) return walking;
  const eighth = (Math.round(facing / (Math.PI / 4)) * Math.PI) / 4;
  const axis = (value: number) => (Math.abs(value) < 0.5 ? 0 : value > 0 ? 1 : -1);
  return { x: axis(Math.cos(eighth)), z: axis(Math.sin(eighth)) };
}

function rest(player: Player, seconds: number): Player {
  if (player.pingCooldown === 0) return player;
  return { ...player, pingCooldown: Math.max(0, player.pingCooldown - seconds) };
}

/** Counts one tick of a roll. At its end the player stands, or goes on with the move that is waiting. */
function rollOn(player: Player): Player {
  if (player.roll === 0) return player;
  if (player.roll > 1) return { ...player, roll: player.roll - 1 };
  const landed = { ...player, roll: 0, input: STANDING, queued: [] };
  const [next] = player.queued;
  return next ? startMove(landed, next) : landed;
}

export function movePlayers(players: readonly Player[], seconds: number, solids: readonly Box[] = OBSTACLES): readonly Player[] {
  return mapChanged(players, (player) => {
    const rested = rest(player, seconds);
    if (player.input.x === 0 && player.input.z === 0) return rested;
    const speed = player.roll > 0 ? ROLL.speed : walkingSpeed(player.hp);
    const { x, z } = walk(player, player.input, speed, seconds, solids);
    return rollOn({ ...rested, x, z, moveTicks: player.moveTicks + 1 });
  });
}

/** Nothing can hurt a player who is downed, early in a dodge, or just hit. */
export function isSafe({ hp, roll, safe }: Pick<Player, "hp" | "roll" | "safe">): boolean {
  return hp === 0 || safe > 0 || (roll >= ROLL.safe.from && roll <= ROLL.safe.to);
}
