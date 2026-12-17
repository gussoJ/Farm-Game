import { clampToOpen } from "./world";
import { mapChanged, type MoveInput, type Player, type Point, type QueuedMove } from "./state";
import {
  CONTACT_GAP,
  DOWNED_SPEED,
  FARM_HALF_SIZE,
  HIT,
  LAG,
  OBSTACLES,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  ROLL,
  SPEED_CHANGE_PER_TICK,
  SPRINT_SPEED,
  STAMINA,
  TICK_HZ,
} from "./tuning";

/** Something solid, as a box around a middle point. */
export interface Box extends Point {
  readonly halfWidth: number;
  readonly halfDepth: number;
}

/** A numbered move or dodge, as sent by the client. */
export type Move = MoveInput & { readonly seq: number; readonly roll: boolean; readonly sprint?: boolean };

const TICK = 1 / TICK_HZ;
const STANDING: MoveInput = { x: 0, z: 0 };
const STILL: Point = { x: 0, z: 0 };

export function clampToFarm(value: number): number {
  return Math.min(FARM_HALF_SIZE, Math.max(-FARM_HALF_SIZE, value));
}

/** True if a point is in a box, or closer to it than `margin`. */
export function isInside({ x, z }: Point, box: Box, margin: number): boolean {
  return Math.abs(x - box.x) < box.halfWidth + margin && Math.abs(z - box.z) < box.halfDepth + margin;
}

/**
 * Where a step of `by` meters ends. It stops exactly where it touches something.
 * Each axis is tried alone, which lets a player slide along a wall and round a corner instead of sticking.
 */
export function slide(from: Point, by: Point, solids: readonly Box[] = OBSTACLES): Point {
  if (by.x === 0 && by.z === 0) return from;
  // Players never leave open ground: the ways in are for enemies.
  const wanted = clampToOpen({ x: from.x + by.x, z: from.z + by.z });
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

/** Where a walk of `seconds` at an even `speed` ends. */
export function walk(from: Point, input: MoveInput, speed: number, seconds: number, solids: readonly Box[] = OBSTACLES): Point {
  const length = Math.hypot(input.x, input.z);
  if (length === 0) return from;
  const step = (speed * seconds) / length;
  return slide(from, { x: input.x * step, z: input.z * step }, solids);
}

/** Sprinting needs breath, and hands free of the trigger and the knife. */
export function isSprinting({ sprinting, stamina, firing, chopping, hp, roll, input }: Player): boolean {
  return sprinting && stamina > 0 && !firing && chopping === null && hp > 0 && roll === 0 && (input.x !== 0 || input.z !== 0);
}

export function walkingSpeed(player: Player): number {
  if (player.hp === 0) return DOWNED_SPEED;
  return isSprinting(player) ? SPRINT_SPEED : PLAYER_SPEED;
}

/** The way a player rolls: where they walk, or if they stand still, the closest of the eight ways they can walk. */
export function rollDirection(walking: MoveInput, facing: number): MoveInput {
  if (walking.x !== 0 || walking.z !== 0) return walking;
  const eighth = (Math.round(facing / (Math.PI / 4)) * Math.PI) / 4;
  const axis = (value: number) => (Math.abs(value) < 0.5 ? 0 : value > 0 ? 1 : -1);
  return { x: axis(Math.cos(eighth)), z: axis(Math.sin(eighth)) };
}

/** Which tick of a dodge is under way, from 1 to ROLL.ticks, or 0. Between ticks `roll` already names the next one. */
export function rollStage({ roll }: Pick<Player, "roll">): number {
  return Math.max(0, roll - 1);
}

/** Nothing can hurt a player who is downed, early in a dodge, or just hit. Asked after the tick's movement. */
export function isSafe({ hp, roll, safe }: Pick<Player, "hp" | "roll" | "safe">): boolean {
  const stage = rollStage({ roll });
  return hp === 0 || safe > 0 || (stage >= ROLL.safe.from && stage <= ROLL.safe.to);
}

export function canRoll({ hp, roll, stamina }: Player): boolean {
  return hp > 0 && roll === 0 && stamina >= ROLL.cost - ROLL.leniency;
}

function begin(player: Player, { seq, x, z, roll, sprint }: Move): Player {
  const sprinting = sprint ?? player.sprinting;
  if (!roll) return { ...player, input: { x, z }, sprinting, moveSeq: seq, moveTicks: 0 };
  // Refused for want of breath: the number still counts, so the client sees where it really went.
  if (!canRoll(player)) return { ...player, sprinting, moveSeq: seq, moveTicks: 0 };
  const stamina = Math.max(0, player.stamina - ROLL.cost);
  return { ...player, input: { x, z }, sprinting, moveSeq: seq, moveTicks: 0, roll: 1, stamina, rest: STAMINA.rest };
}

/** A dodge pressed during a dodge replaces whatever waited; a move goes after a waiting dodge, or replaces a waiting move. */
function queue(queued: readonly QueuedMove[], move: QueuedMove): readonly QueuedMove[] {
  if (move.roll) return [move];
  return queued[0]?.roll ? [queued[0], move] : [move];
}

/** Starts a move or dodge at once, or as soon as the dodge under way allows. */
export function takeMove(player: Player, move: Move): Player {
  if (player.roll > 0) {
    const { seq, x, z, roll } = move;
    return { ...player, queued: queue(player.queued, { seq, x, z, roll, sprint: move.sprint ?? player.sprinting }) };
  }
  return begin(player, move);
}

/** Speeds up or slows down toward `wanted`, by no more than a tick allows. */
function approach(velocity: Point, wanted: Point): Point {
  const dx = wanted.x - velocity.x;
  const dz = wanted.z - velocity.z;
  const change = Math.hypot(dx, dz);
  if (change <= SPEED_CHANGE_PER_TICK) return wanted;
  const share = SPEED_CHANGE_PER_TICK / change;
  return { x: velocity.x + dx * share, z: velocity.z + dz * share };
}

function velocityOf(player: Player): Point {
  const { input, roll } = player;
  const length = Math.hypot(input.x, input.z);
  const speed = roll > 0 ? (ROLL.steps[roll - 1] ?? 0) / TICK : walkingSpeed(player);
  const wanted = length === 0 ? STILL : { x: (input.x / length) * speed, z: (input.z / length) * speed };
  // A dodge goes at its own speed at once; walking eases in and out.
  return roll > 0 ? wanted : approach(player.velocity, wanted);
}

/** What part of the knockback this tick pushes. */
function knockStep({ knock }: Player): Point {
  if (knock.x === 0 && knock.z === 0) return STILL;
  if (Math.hypot(knock.x, knock.z) < HIT.knockEnd) return knock;
  return { x: knock.x * HIT.knockShare, z: knock.z * HIT.knockShare };
}

function breathe(player: Player, spent: number): Pick<Player, "stamina" | "rest"> {
  if (spent > 0) return { stamina: Math.max(0, player.stamina - spent), rest: STAMINA.rest };
  if (player.rest > 0) return { stamina: player.stamina, rest: player.rest - 1 };
  return { stamina: Math.min(STAMINA.max, player.stamina + STAMINA.regain * TICK), rest: 0 };
}

/** Counts one tick of a dodge. At its end the player stands, or goes on with what waited. */
function rollOn(player: Player): Player {
  if (player.roll === 0) return player;
  if (player.roll < ROLL.ticks) return { ...player, roll: player.roll + 1 };
  const landed = { ...player, roll: 0, input: STANDING, queued: [] };
  return player.queued.reduce<Player>((each, move) => takeMove(each, move), landed);
}

function settleLag({ lag, lagWanted }: Player): number {
  return Math.min(LAG.most, Math.max(0, lag + Math.max(-LAG.rate, Math.min(LAG.rate, lagWanted - lag))));
}

/**
 * One server tick of one player: walking, dodging, knockback and stamina.
 * The client runs exactly the same ticks to predict its own player.
 */
export function stepPlayer(player: Player, solids: readonly Box[] = OBSTACLES): Player {
  const velocity = velocityOf(player);
  const knocked = knockStep(player);
  const by = { x: velocity.x * TICK + knocked.x, z: velocity.z * TICK + knocked.z };
  const { x, z } = slide(player, by, solids);
  const knock = { x: player.knock.x - knocked.x, z: player.knock.z - knocked.z };
  const spent = isSprinting(player) ? STAMINA.sprint * TICK : 0;
  const breath = breathe(player, spent);
  const moved: Player = {
    ...player,
    ...breath,
    // Run dry, Shift must be pressed again, or the bar would never fill while it is held.
    sprinting: player.sprinting && !(spent > 0 && breath.stamina === 0),
    x,
    z,
    velocity,
    knock: knocked === player.knock ? STILL : knock,
    moveTicks: player.moveTicks + 1,
    safe: Math.max(0, player.safe - 1),
    lag: settleLag(player),
    pingCooldown: Math.max(0, player.pingCooldown - TICK),
  };
  return rollOn(moved);
}

/** Nothing about this player would change in a tick, so snapshots can skip them. */
function isAtRest(player: Player): boolean {
  const { input, velocity, knock, roll, stamina, safe, pingCooldown, lag, lagWanted } = player;
  const isStill = input.x === 0 && input.z === 0 && velocity.x === 0 && velocity.z === 0 && knock.x === 0 && knock.z === 0;
  return isStill && roll === 0 && stamina === STAMINA.max && safe === 0 && pingCooldown === 0 && lag === lagWanted;
}

/** Moves everyone on by whole ticks, so the client can predict them exactly. `seconds` is normally one tick. */
export function movePlayers(players: readonly Player[], seconds: number, solids: readonly Box[] = OBSTACLES): readonly Player[] {
  let moved = players;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) {
    moved = mapChanged(moved, (player) => (isAtRest(player) ? player : stepPlayer(player, solids)));
  }
  return moved;
}
