import { type Box, type Move, stepPlayer, takeMove } from "../../../shared/movement";
import type { Player, Point } from "../../../shared/state";
import { TICK_HZ } from "../../../shared/tuning";

const TICK_MS = 1000 / TICK_HZ;
/** How quickly a correction is blended away, per second. */
const SMOOTHING_RATE = 12;
/** Beyond this many meters something unusual happened, such as rejoining, so jump straight there. */
const SNAP_DISTANCE = 3;
/** How long to remember when each move began, in milliseconds. Longer than any playable ping. */
const MEMORY_MS = 3000;

interface Planned {
  readonly move: Move;
  /** Client time it was pressed. */
  readonly at: number;
}

/** What the player looks like now: the last whole tick, and where to draw them between ticks. */
export interface Predicted {
  readonly state: Player;
  readonly drawn: Point;
}

const lerp = (from: Point, to: Point, t: number): Point => ({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t });

/** Every move number the server already has, started or waiting. */
const knownTo = (server: Player): number => Math.max(server.moveSeq, ...server.queued.map(({ seq }) => seq));

/**
 * Moves your own character at once instead of waiting for the server.
 *
 * The server reports "after N ticks of your move S, this is you". Each move runs in whole ticks from the moment it
 * began, on both sides, with the very same rules. So the client starts from the server's word at the moment it
 * describes, and plays its own moves the server has not seen yet on top. Any difference is blended away in the drawing.
 */
export function createPrediction(start: Player, startedAt: number) {
  let base = start;
  let baseAt = startedAt;
  let plans: readonly Planned[] = [];
  /** Client time each move began, which ties the server's tick count to the client's clock. */
  let starts = new Map<number, number>([[start.moveSeq, startedAt - start.moveTicks * TICK_MS]]);
  let offset: Point = { x: 0, z: 0 };
  let drawnAt = startedAt;

  /** Plays everything from the server's word up to `now`. */
  function replay(now: number, solids: readonly Box[], firing: boolean): Predicted {
    let state: Player = { ...base, firing };
    let t = baseAt;
    const waiting = [...plans];
    for (;;) {
      const plan = waiting[0];
      const planAt = plan && Math.max(plan.at, t);
      if (plan && planAt !== undefined && planAt < t + TICK_MS && planAt <= now) {
        waiting.shift();
        if (state.roll > 0) {
          state = takeMove(state, plan.move);
          continue;
        }
        // A move starts between ticks, from wherever the player is drawn at that moment.
        state = takeMove({ ...state, ...lerp(state, stepPlayer(state, solids), (planAt - t) / TICK_MS) }, plan.move);
        t = planAt;
        starts.set(plan.move.seq, t);
        continue;
      }
      if (t + TICK_MS > now) break;
      const seq = state.moveSeq;
      state = stepPlayer(state, solids);
      t += TICK_MS;
      // A move that waited for a dodge starts on the tick it ends.
      if (state.moveSeq !== seq) starts.set(state.moveSeq, t);
    }
    return { state, drawn: lerp(state, stepPlayer(state, solids), (now - t) / TICK_MS) };
  }

  let largest = 0;

  return {
    /** Adds a move or dodge pressed at `now`. */
    plan(move: Move, now: number): void {
      plans = [...plans, { move, at: now }];
    },

    /** Takes the server's word. The drawing keeps its place and drifts to the new one. */
    reconcile(server: Player, now: number, solids: readonly Box[], firing: boolean): void {
      const before = replay(now, solids, firing).drawn;
      const began = starts.get(server.moveSeq);
      const known = knownTo(server);
      plans = plans.filter(({ move }) => move.seq > known);
      base = server;
      // The server has not seen the next move yet, but on this client it began here, so the server's word is about then.
      // Not during a dodge, where the next move waits for its end anyway.
      const next = (server.roll === 0 && plans[0]?.at) || now;
      baseAt = Math.min(now, next, began === undefined ? now : began + server.moveTicks * TICK_MS);
      starts = new Map([...starts].filter(([seq, at]) => seq >= server.moveSeq || now - at < MEMORY_MS));
      const after = replay(now, solids, firing).drawn;
      const dx = before.x - after.x;
      const dz = before.z - after.z;
      largest = Math.max(largest, Math.hypot(dx, dz));
      offset = Math.hypot(offset.x + dx, offset.z + dz) > SNAP_DISTANCE ? { x: 0, z: 0 } : { x: offset.x + dx, z: offset.z + dz };
    },

    /** Call once a frame. */
    frame(now: number, solids: readonly Box[], firing: boolean): Predicted {
      const keep = Math.exp((-SMOOTHING_RATE * Math.max(0, now - drawnAt)) / 1000);
      drawnAt = now;
      offset = { x: offset.x * keep, z: offset.z * keep };
      const { state, drawn } = replay(now, solids, firing);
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
