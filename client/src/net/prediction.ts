import { advance, type Box, type Move, type Puddle, stepTick } from "../../../shared/movement";
import { type Body, USUAL_BODY } from "../../../shared/skills";
import type { Player, Point, QueuedMove } from "../../../shared/state";
import { TICK_HZ, TIMING } from "../../../shared/tuning";

const TICK_MS = 1000 / TICK_HZ;
/** How quickly a correction is blended away, per second. */
const SMOOTHING_RATE = 12;
/** Beyond this many meters something unusual happened, such as rejoining, so jump straight there. */
const SNAP_DISTANCE = 3;
/** How long to remember when each move began, in milliseconds. Longer than any playable ping. */
const MEMORY_MS = 3000;
/** How long our own shot's kick waits for the server to fire it too, in milliseconds. */
const KICK_MS = 1000;

/** What the player looks like now: the last whole tick, and where to draw them between ticks. */
export interface Predicted {
  readonly state: Player;
  readonly drawn: Point;
}

const lerp = (from: Point, to: Point, t: number): Point => ({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t });

const waiting = ({ seq, x, z, roll, sprint, after, thrown }: Move, sprinting: boolean): QueuedMove => ({
  ...{ seq, x, z, roll, sprint: sprint ?? sprinting },
  ...(after !== undefined && { after }),
  ...(thrown && { thrown }),
});

/** One of our own moves, with the client time its key was pressed. */
type Planned = Move & { readonly pressedAt: number };

/** The server's word is from past the moment our next move began, which it will go back to when that move arrives. */
function isOvertaken(server: Player, plans: readonly Move[]): boolean {
  const next = plans.find(({ seq }) => seq > server.moveSeq);
  const late = server.moveTicks - (next?.after ?? server.moveTicks);
  return server.roll === 0 && server.queued.length === 0 && late > 0 && late <= TIMING.most;
}

/** A move the server holds back starts no later than it says: it lets nobody name a moment far ahead. */
function heldBack(move: Planned, { queued }: Player): Planned {
  const after = queued.find(({ seq }) => seq === move.seq)?.after;
  return after !== undefined && move.after !== undefined && after < move.after ? { ...move, after } : move;
}

/** What the ground and the body do to every step: puddles, whether running is free, and what boots and skills make of the player. */
interface Footing {
  readonly puddles: readonly Puddle[];
  readonly calm: boolean;
  readonly body: Body;
}

const advanceOn = (player: Player, ticks: number, solids: readonly Box[], { puddles, calm, body }: Footing) => advance(player, ticks, solids, puddles, calm, body);

/** Goes on from `first` with a push added, for `more` ticks. */
function kickedAt(first: ReturnType<typeof advance>, by: Point, more: number, solids: readonly Box[], split: number, footing: Footing) {
  const knock = { x: first.state.knock.x + by.x, z: first.state.knock.z + by.z };
  const rest = advanceOn({ ...first.state, knock }, first.left + more, solids, footing);
  return { ...rest, began: [...first.began, ...rest.began.map((each) => ({ ...each, at: each.at + split }))] };
}

/**
 * Moves your own character at once instead of waiting for the server.
 *
 * The server reports "after N ticks of your move S, this is you". Each move says how many ticks into the move before
 * it began, and both sides play the same rules from there. So the client starts from the server's word at the moment
 * it describes, and plays its own moves the server has not seen yet on top. Any difference is blended away.
 */
export function createPrediction(start: Player, startedAt: number) {
  let base = start;
  let baseAt = startedAt;
  let plans: readonly Planned[] = [];
  /** Client time each move began, which ties the server's tick count to the client's clock. */
  let starts = new Map<number, number>([[start.moveSeq, startedAt - start.moveTicks * TICK_MS]]);
  let offset: Point = { x: 0, z: 0 };
  let drawnAt = startedAt;
  let largest = 0;
  /** Our own shot's push, until the server's word carries it. */
  let kicked: { readonly by: Point; readonly at: number } | null = null;
  let footing: Footing = { puddles: [], calm: false, body: USUAL_BODY };

  /** Plays everything from the server's word up to `now`. `left` is the part of a tick since the last whole one. */
  function replay(now: number, solids: readonly Box[]) {
    // Moves the server holds back are ours, and our own record says best when each began.
    const queued = plans.map((move) => waiting(move, base.sprinting));
    const ticks = Math.max(0, (now - baseAt) / TICK_MS);
    // The kick starts on the first whole tick after the shot, or at once if the server's word is from after it.
    const split = kicked ? Math.max(0, Math.ceil((kicked.at - baseAt) / TICK_MS)) : ticks;
    // The trigger stays as the server last said: our own would stop or start a sprint in ticks already drawn.
    const start = { ...base, phase: 0, queued };
    const played = split < ticks && kicked ? kickedAt(advanceOn(start, split, solids, footing), kicked.by, ticks - split, solids, split, footing) : advanceOn(start, ticks, solids, footing);
    for (const { seq, at } of played.began) starts.set(seq, baseAt + at * TICK_MS);
    return played;
  }

  function draw(now: number, solids: readonly Box[]): Predicted {
    const { state, left } = replay(now, solids);
    return { state, drawn: lerp(state, stepTick(state, solids, footing.puddles, footing.calm, footing.body), left) };
  }

  return {
    /** Adds a move or dodge pressed at `now`. Returns how many ticks into the move before it began, for the server. */
    plan(move: Move, now: number, solids: readonly Box[]): number {
      const { state, left } = replay(now, solids);
      const before = plans.at(-1)?.seq ?? base.moveSeq;
      // Behind a move that has not started yet, such as the one after a dodge, it starts together with it.
      const after = state.moveSeq === before ? state.moveTicks + left : 0;
      plans = [...plans, { ...move, after, pressedAt: now }];
      return after;
    },

    /** Our own shot pushed us back by `by`: shown at once, and the server will push the same. */
    kick(by: Point, now: number): void {
      kicked = { by, at: now };
    },

    isKicked: (): boolean => kicked !== null,

    /** The spitters' puddles on the farm now, which slow walking as they do on the server. */
    wet(now: readonly Puddle[]): void {
      footing = { ...footing, puddles: now };
    },

    /** Whether it is day, when running is free on the server too. */
    calm(now: boolean): void {
      footing = { ...footing, calm: now };
    },

    /** What this seat's boots and skills make of the player, which the server walks and dodges with too. */
    body(now: Body): void {
      footing = { ...footing, body: now };
    },

    /** Takes the server's word. The drawing keeps its place and drifts to the new one. */
    reconcile(server: Player, now: number, solids: readonly Box[]): void {
      // Sent before our next move reached it, but from after that move began: the server plays it again from then.
      if (isOvertaken(server, plans)) return;
      const before = draw(now, solids).drawn;
      // The server's own push shows as its push growing. One that only fades is still the shot before, and must not drop this one's.
      const isPushed = Math.hypot(server.knock.x, server.knock.z) > Math.hypot(base.knock.x, base.knock.z);
      // shortcut: a kick the server never sends back is dropped after KICK_MS, fine while kicks come one per shot.
      if (kicked && (isPushed || now - kicked.at > KICK_MS)) kicked = null;
      const began = starts.get(server.moveSeq);
      plans = plans.filter(({ seq }) => seq > server.moveSeq).map((move) => heldBack(move, server));
      base = server;
      // Its word is never from our future. From rest the server starts a move on the tick before the one it arrived in, on a quick
      // connection before the key was pressed here: the move then began that much sooner, or every later word would jump ahead too.
      // Nor is it from before we pressed what it holds back: after standing still the server is behind for good, and without this
      // every move would be sent for a moment it has yet to reach, and wait there. Less than a tick is only its timer running late.
      const dated = began === undefined ? now : began + server.moveTicks * TICK_MS;
      const heard = plans.findLast(({ seq }) => server.queued.some((each) => each.seq === seq))?.pressedAt ?? -Infinity;
      const earliest = heard - server.phase * TICK_MS;
      baseAt = Math.min(now, earliest - dated > TICK_MS ? earliest : dated);
      if (began !== undefined) starts.set(server.moveSeq, baseAt - server.moveTicks * TICK_MS);
      starts = new Map([...starts].filter(([seq, at]) => seq >= server.moveSeq || now - at < MEMORY_MS));
      const after = draw(now, solids).drawn;
      const dx = before.x - after.x;
      const dz = before.z - after.z;
      largest = Math.max(largest, Math.hypot(dx, dz));
      offset = Math.hypot(offset.x + dx, offset.z + dz) > SNAP_DISTANCE ? { x: 0, z: 0 } : { x: offset.x + dx, z: offset.z + dz };
    },

    /** Call once a frame. */
    frame(now: number, solids: readonly Box[]): Predicted {
      const keep = Math.exp((-SMOOTHING_RATE * Math.max(0, now - drawnAt)) / 1000);
      drawnAt = now;
      offset = { x: offset.x * keep, z: offset.z * keep };
      const { state, drawn } = draw(now, solids);
      return { state, drawn: { x: drawn.x + offset.x, z: drawn.z + offset.z } };
    },

    /** Size of the correction still being blended away, in meters. */
    error: (): number => Math.hypot(offset.x, offset.z),

    /** The largest correction the server's word made since the last call, in meters. For the F3 panel. */
    largestCorrection: (): number => {
      const seen = largest;
      largest = 0;
      return seen;
    },
  };
}

export type Prediction = ReturnType<typeof createPrediction>;
