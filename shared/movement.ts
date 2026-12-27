import { clampToOpen, EVERY_LAND, HOME_SOLIDS } from "./world";
import { distance, type Farm, type GameEvent, type GearId, mapChanged, type MoveInput, type Player, type Point, type QueuedMove, seatFarm, type Slot, type World } from "./state";
import {
  CONTACT_GAP,
  DOWNED_SPEED,
  FARM_HALF_SIZE,
  HIT,
  LAG,
  BLUEPRINT_EFFECTS,
  CROWD_PUSH,
  GEAR_EFFECTS,
  PLAYER_RADIUS,
  HEAVY_WALK,
  PLAYER_SPEED,
  ROLL,
  SPEED_CHANGE_PER_TICK,
  SPITTER,
  SPRINT_SPEED,
  STAMINA,
  TICK_HZ,
  TIMING,
} from "./tuning";

/** Something solid, as a box around a middle point. */
export interface Box extends Point {
  readonly halfWidth: number;
  readonly halfDepth: number;
}

/** A spitter's puddle, where walking covers only part of the way. */
export interface Puddle extends Point {
  readonly radius: number;
}

export const puddlesOf = (patches: World["farm"]["patches"]): readonly Puddle[] => patches.filter(({ kind }) => kind === "spit");

/** The boots a player wears, which change how they walk and dodge. Null: none. */
export type Boots = GearId | null;

/** The boots this seat wears. */
export const bootsOf = (farm: Farm, slot: Slot): Boots => seatFarm(farm, slot).outfit.worn.boots;

/** A dodge goes through a puddle at full speed, and so does anyone in muddy boots. */
const isWading = (player: Player, puddles: readonly Puddle[], boots: Boots): boolean =>
  boots !== "muddy" && player.roll === 0 && puddles.some((puddle) => Math.hypot(player.x - puddle.x, player.z - puddle.z) <= puddle.radius);

const ROLL_METERS = ROLL.steps.reduce((sum, step) => sum + step, 0);

/** Meters a whole dodge covers: farther in grippy boots, shorter when a spring stock throws. */
function rollMeters({ thrown }: Pick<Player, "thrown">, boots: Boots): number {
  if (thrown) return BLUEPRINT_EFFECTS.springStockMeters;
  return ROLL_METERS + (boots === "grippy" ? GEAR_EFFECTS.grippyDodge : 0);
}

/** Meters one tick of a dodge covers. Every tick is stretched alike, so the dodge keeps its shape. */
const rollStep = (player: Pick<Player, "roll" | "thrown">, boots: Boots): number => ((ROLL.steps[player.roll - 1] ?? 0) * rollMeters(player, boots)) / ROLL_METERS;

/** By day nothing hunts anyone, so running is free. The dodge still costs. */
export const isCalm = ({ phase }: Pick<Farm, "phase">): boolean => phase !== "night";

/** A numbered move or dodge, as sent by the client. */
export type Move = MoveInput & { readonly seq: number; readonly roll: boolean; readonly sprint?: boolean; readonly after?: number; readonly thrown?: boolean };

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
export function slide(from: Point, by: Point, solids: readonly Box[] = HOME_SOLIDS): Point {
  if (by.x === 0 && by.z === 0) return from;
  // Players never leave the land: the ways in are for enemies. Land not bought is in `solids` (closedLand).
  const wanted = clampToOpen({ x: from.x + by.x, z: from.z + by.z }, EVERY_LAND);
  // Someone already inside something may always walk out of it, but not into anything else.
  const around = solids.filter((box) => !isInside(from, box, PLAYER_RADIUS));
  const gap = PLAYER_RADIUS + CONTACT_GAP;
  const x = around.reduce((reached, box) => {
    if (!isInside({ x: reached, z: from.z }, box, PLAYER_RADIUS)) return reached;
    return box.x + Math.sign(from.x - box.x) * (box.halfWidth + gap);
  }, wanted.x);
  const z = around.reduce((reached, box) => {
    if (!isInside({ x, z: reached }, box, PLAYER_RADIUS)) return reached;
    return box.z + Math.sign(from.z - box.z) * (box.halfDepth + gap);
  }, wanted.z);
  return { x, z };
}

/** Where a walk of `seconds` at an even `speed` ends. */
export function walk(from: Point, input: MoveInput, speed: number, seconds: number, solids: readonly Box[] = HOME_SOLIDS): Point {
  const length = Math.hypot(input.x, input.z);
  if (length === 0) return from;
  const step = (speed * seconds) / length;
  return slide(from, { x: input.x * step, z: input.z * step }, solids);
}

/** Sprinting needs breath, and hands free of the trigger and the knife. */
export function isSprinting({ sprinting, stamina, firing, chopping, hp, roll, input }: Player): boolean {
  return sprinting && stamina > 0 && !firing && chopping === null && hp > 0 && roll === 0 && (input.x !== 0 || input.z !== 0);
}

export function walkingSpeed(player: Player, boots: Boots = null): number {
  if (player.hp === 0) return DOWNED_SPEED;
  const heavy = player.tool === "mortar" || player.tool === "blunderbuss" ? HEAVY_WALK : 1;
  const light = boots === "light" ? GEAR_EFFECTS.lightSpeed : 1;
  return (isSprinting(player) ? SPRINT_SPEED : PLAYER_SPEED) * heavy * light;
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

/** Nothing can hurt a player who is downed, early in a dodge or a throw, or just hit. Asked after the tick's movement. */
export function isSafe({ hp, roll, safe, thrown }: Pick<Player, "hp" | "roll" | "safe" | "thrown">): boolean {
  const stage = rollStage({ roll });
  const last = thrown ? BLUEPRINT_EFFECTS.springStockSafeTicks : ROLL.safe.to;
  return hp === 0 || safe > 0 || (stage >= ROLL.safe.from && stage <= last);
}

export function canRoll({ hp, roll, stamina }: Player): boolean {
  return hp > 0 && roll === 0 && stamina >= ROLL.cost - ROLL.leniency;
}

function begin(player: Player, { seq, x, z, roll, sprint, thrown }: Move): Player {
  const sprinting = sprint ?? player.sprinting;
  if (!roll) return { ...player, input: { x, z }, sprinting, moveSeq: seq, moveTicks: 0 };
  // The shot that throws was paid for when it arrived: the throw costs no breath, and only a downed player stays put.
  if (thrown) return player.hp > 0 ? { ...player, input: { x, z }, sprinting, moveSeq: seq, moveTicks: 0, roll: 1, thrown } : { ...player, sprinting, moveSeq: seq, moveTicks: 0 };
  // Refused for want of breath: the number still counts, so the client sees where it really went.
  if (!canRoll(player)) return { ...player, sprinting, moveSeq: seq, moveTicks: 0 };
  const stamina = Math.max(0, player.stamina - ROLL.cost);
  // A throw cut off by leaving is still marked; this dodge is a whole one.
  return { ...player, input: { x, z }, sprinting, moveSeq: seq, moveTicks: 0, roll: 1, thrown: false, stamina, rest: STAMINA.rest };
}

/** The latest moment a waiting move may name: TIMING.most ticks past the earliest it could start behind the move before it. */
function latest({ queued, roll, moveTicks }: Player): number {
  const before = queued.at(-1);
  const earliest = before ? (before.roll ? ROLL.ticks : 0) : roll > 0 ? ROLL.ticks : moveTicks;
  return earliest + TIMING.most;
}

/** Puts a move in line behind the others. Past TIMING.waiting of them, it no longer waits for its moment. */
function enqueue(player: Player, { seq, x, z, roll, sprint, after, thrown }: Move): Player {
  const isTimed = after !== undefined && player.queued.length < TIMING.waiting;
  const timing = isTimed && { after: Math.min(after, latest(player)) };
  const waiting: QueuedMove = { seq, x, z, roll, sprint: sprint ?? player.sprinting, ...timing, ...(thrown && { thrown }) };
  // A full line gives its last place to the newest, so a flood cannot grow it and the last word still counts.
  return { ...player, queued: [...player.queued.slice(0, TIMING.line - 1), waiting] };
}

/** Starts a move or dodge at once, or once the dodge under way and the moves already waiting allow. */
export function takeMove(player: Player, move: Move): Player {
  return player.roll > 0 || player.queued.length > 0 ? enqueue(player, move) : begin(player, move);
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

function velocityOf(player: Player, boots: Boots): Point {
  const { input, roll } = player;
  const length = Math.hypot(input.x, input.z);
  const speed = roll > 0 ? rollStep(player, boots) / TICK : walkingSpeed(player, boots);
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

/** Counts one tick of a dodge. At its end the player stands, and what waited may start. */
function rollOn(player: Player): Player {
  if (player.roll === 0) return player;
  if (player.roll < ROLL.ticks) return { ...player, roll: player.roll + 1 };
  return { ...player, roll: 0, thrown: false, input: STANDING };
}

function settleLag({ lag, lagWanted }: Player): number {
  return Math.min(LAG.most, Math.max(0, lag + Math.max(-LAG.rate, Math.min(LAG.rate, lagWanted - lag))));
}

/** One whole tick of the move under way: walking, dodging, knockback and stamina. Waiting moves wait. */
export function stepTick(player: Player, solids: readonly Box[] = HOME_SOLIDS, puddles: readonly Puddle[] = [], calm = false, boots: Boots = null): Player {
  const walking = velocityOf(player, boots);
  const share = isWading(player, puddles, boots) ? SPITTER.puddleSlow : 1;
  const velocity = share === 1 ? walking : { x: walking.x * share, z: walking.z * share };
  const knocked = knockStep(player);
  const by = { x: velocity.x * TICK + knocked.x, z: velocity.z * TICK + knocked.z };
  const { x, z } = slide(player, by, solids);
  const knock = { x: player.knock.x - knocked.x, z: player.knock.z - knocked.z };
  const spent = !calm && isSprinting(player) ? STAMINA.sprint * TICK : 0;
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

/** Ticks until the first waiting move starts, counted on the grid of the move under way. Null while dodging or with none. */
function dueIn({ queued, roll, moveTicks }: Player): number | null {
  const next = queued[0];
  if (!next || roll > 0) return null;
  return Math.max(0, inMillionths((next.after ?? 0) - moveTicks));
}

/** A move started when it began: possibly between two ticks, from wherever the player was by then. */
function startWaiting(player: Player, due: number, solids: readonly Box[], puddles: readonly Puddle[], calm: boolean, boots: Boots): Player {
  const [next, ...rest] = player.queued;
  if (!next) return player;
  const ahead = stepTick(player, solids, puddles, calm, boots);
  // Part of the tick's way, stopping at solids: straight across would cut a corner the whole tick goes round.
  const { x, z } = slide(player, { x: (ahead.x - player.x) * due, z: (ahead.z - player.z) * due }, solids);
  // The part of a push this part of the tick used is spent, or a key pressed mid-push would push further.
  const pushed = knockStep(player);
  const knock = { x: player.knock.x - pushed.x * due, z: player.knock.z - pushed.z * due };
  return begin({ ...player, x, z, knock, queued: rest }, next);
}

/** Parts of a tick are kept in millionths, so sums like a third plus two thirds come out whole on both sides. */
const inMillionths = (ticks: number): number => Math.round(ticks * 1e6) / 1e6;

/** What started when, in ticks from the start of `advance`. */
export interface Began {
  readonly seq: number;
  readonly at: number;
}

/**
 * Plays `ticks` of time: whole ticks of each move, and every waiting move at its moment, even between ticks.
 * The server plays one tick at a time; the client plays from the server's word up to now, with the same result.
 */
export function advance(player: Player, ticks: number, solids: readonly Box[] = HOME_SOLIDS, puddles: readonly Puddle[] = [], calm = false, boots: Boots = null) {
  let state = player;
  let left = inMillionths(ticks);
  const began: Began[] = [];
  for (;;) {
    const due = dueIn(state);
    if (due !== null && due < 1 && due <= left) {
      state = startWaiting(state, due, solids, puddles, calm, boots);
      left = inMillionths(left - due);
      began.push({ seq: state.moveSeq, at: ticks - left });
    } else if (left >= 1) {
      state = stepTick(state, solids, puddles, calm, boots);
      left -= 1;
    } else {
      return { state, left, began };
    }
  }
}

/**
 * One server tick of one player. A move that began between ticks leaves this player a part of a tick behind the
 * server's clock, kept in `phase` and made up later.
 */
export function stepPlayer(player: Player, solids: readonly Box[] = HOME_SOLIDS, puddles: readonly Puddle[] = [], calm = false, boots: Boots = null): Player {
  const { state, left } = advance(player, 1 + player.phase, solids, puddles, calm, boots);
  return { ...state, phase: left };
}

/** The parts of a player that moving changes, so a late move can be played again from a few ticks back. */
function movementOf(player: Player): Partial<Player> {
  const { x, z, velocity, input, sprinting, stamina, rest, roll, thrown, queued, moveSeq, moveTicks, phase, knock, safe } = player;
  return { x, z, velocity, input, sprinting, stamina, rest, roll, thrown, queued, moveSeq, moveTicks, phase, knock, safe };
}

/** A player as they move on, with every tick of the way, so later moves can find where they were. */
interface Replayed {
  readonly player: Player;
  readonly trail: readonly (readonly Player[])[];
}

/**
 * Plays a move that arrived late from where the player was when it really began, if that was only a few ticks ago.
 * The way there is written into the trail, since that is now where the player was.
 */
function startLate(world: World, player: Player, move: Move & { readonly after: number }, solids: readonly Box[]): Replayed | null {
  const back = Math.floor(move.after);
  const trail = world.trail ?? [];
  // The latest tick before it began: in the move under way, or with that move still waiting.
  const isBefore = (then: Player) =>
    then.slot === player.slot && (then.moveSeq === player.moveSeq ? then.moveTicks <= back : then.queued.some(({ seq }) => seq === player.moveSeq));
  const index = trail.findIndex((players) => players.some(isBefore));
  const was = trail[index]?.find(isBefore);
  // A hit since then is not played again, nor a shot's kick: the replay would take the step back away.
  if (!was || was.hp !== player.hp || (player.cooldown > was.cooldown && !isUnpushed(player))) return null;
  const ways = [enqueue({ ...player, ...movementOf(was) }, move)];
  // Moves arrive through actions, where the farm is already this seat's.
  const step = (from: Player) => stepPlayer(from, solids, puddlesOf(world.farm.patches), isCalm(world.farm), world.farm.outfit.worn.boots);
  for (let tick = 0; tick <= index; tick += 1) ways.unshift(step(ways[0] ?? player));
  const [now, ...before] = ways;
  const rewritten = trail.map((players, at) => {
    const then = before[at];
    return at > index || !then ? players : players.map((each) => (each.slot === player.slot ? { ...each, ...movementOf(then) } : each));
  });
  return { player: { ...player, ...movementOf(now ?? player) }, trail: rewritten };
}

/**
 * A move from the client, started at the moment it says it began on the client: one that arrived late is played
 * from a few ticks back, and one that arrived early waits. So the client's prediction and the server agree exactly.
 * Bending time is limited to TIMING.most ticks either way.
 */
export function arrive(world: World, player: Player, move: Move, solids: readonly Box[]): World {
  const { player: moved, trail } = timed(world, player, move, solids);
  return { ...world, players: world.players.map((each) => (each.slot === player.slot ? moved : each)), trail };
}

function timed(world: World, player: Player, move: Move, solids: readonly Box[]): Replayed {
  const { after } = move;
  const trail = world.trail ?? [];
  if (after === undefined || player.roll > 0 || player.queued.length > 0) return { player: takeMove(player, move), trail };
  const late = player.moveTicks - after;
  // Resting its ticks may go uncounted, and it ends the same whenever it ends.
  if (late <= 0 && isStill(player) && player.stamina === STAMINA.max) return { player: begin(player, move), trail };
  if (late <= 0) return { player: enqueue(player, move), trail };
  return (late <= TIMING.most && startLate(world, player, { ...move, after }, solids)) || { player: begin(player, move), trail };
}

const isUnpushed = ({ knock }: Player): boolean => knock.x === 0 && knock.z === 0;

/** Not moving and not about to. */
function isStill({ input, velocity, knock, roll, queued }: Player): boolean {
  return input.x === 0 && input.z === 0 && velocity.x === 0 && velocity.z === 0 && knock.x === 0 && knock.z === 0 && roll === 0 && queued.length === 0;
}

/** Nothing about this player would change in a tick, so snapshots can skip them. */
function isAtRest(player: Player): boolean {
  const { stamina, safe, pingCooldown, lag, lagWanted } = player;
  return isStill(player) && stamina === STAMINA.max && safe === 0 && pingCooldown === 0 && lag === lagWanted;
}

/** Moves everyone on by whole ticks, so the client can predict them exactly. `seconds` is normally one tick. */
export function movePlayers(players: readonly Player[], seconds: number, solids: readonly Box[] = HOME_SOLIDS): readonly Player[] {
  let moved = players;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) {
    moved = mapChanged(moved, (player) => (isAtRest(player) ? player : stepPlayer(player, solids)));
  }
  return moved;
}

/**
 * How far `player` is pushed out of a standing partner they overlap, as a knockback, so it eases off and slides along
 * solids. The client sees it come back like any knockback. Nobody pushes or is pushed off a downed player.
 */
export function shoved(player: Player, other: Player | undefined): Point | null {
  if (!other || player.hp === 0 || other.hp === 0 || player.knock.x !== 0 || player.knock.z !== 0) return null;
  const gap = distance(player, other);
  const overlap = PLAYER_RADIUS * 2 - gap;
  if (overlap <= 0) return null;
  // On the very same spot, the first slot steps west and the second east.
  const away = gap > 0 ? { x: (player.x - other.x) / gap, z: (player.z - other.z) / gap } : { x: player.slot === 0 ? -1 : 1, z: 0 };
  const by = Math.min(CROWD_PUSH, overlap / 2);
  return { x: away.x * by, z: away.z * by };
}

function crowded(players: readonly Player[]): readonly Player[] {
  return mapChanged(players, (player) => {
    const push = shoved(player, players.find((each) => each.slot !== player.slot));
    return push ? { ...player, knock: push } : player;
  });
}

/** One tick of everyone's moves, remembering the last few for moves that arrive late. A dodge begun says so. */
function moveOnce(world: World, solids: readonly Box[]): World {
  const puddles = puddlesOf(world.farm.patches);
  const step = (player: Player) => stepPlayer(player, solids, puddles, isCalm(world.farm), bootsOf(world.farm, player.slot));
  const players = mapChanged(crowded(world.players), (player) => (isAtRest(player) ? player : step(player)));
  const rolled: GameEvent[] = players.flatMap((player, index) =>
    player.roll > 0 && !player.thrown && player.moveSeq !== world.players[index]?.moveSeq ? [{ type: "rolled", slot: player.slot }] : [],
  );
  const trail = [world.players, ...(world.trail ?? [])].slice(0, TIMING.most + 1);
  return { ...world, players, trail, events: [...world.events, ...rolled] };
}

/** Moves everyone on by whole ticks, as movePlayers does, and keeps what late moves need. */
export function moveAll(world: World, seconds: number, solids: readonly Box[] = HOME_SOLIDS): World {
  let moved = world;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) moved = moveOnce(moved, solids);
  return moved;
}
