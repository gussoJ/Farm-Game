import { type Box, walk } from "../../../shared/movement";
import type { MoveInput, Player, Point } from "../../../shared/state";
import { TICK_HZ } from "../../../shared/tuning";

/** How quickly a correction is blended away, per second. */
const SMOOTHING_RATE = 10;
/** Beyond this many meters something unusual happened, such as rejoining, so jump straight there. */
const SNAP_DISTANCE = 3;
/** How much of the recent past to remember, in milliseconds. Longer than any playable ping. */
const MEMORY_MS = 2000;

interface Moment extends Point {
  readonly at: number;
}

/**
 * Moves your own character at once instead of waiting for the server.
 *
 * The server reports "after N ticks of your move number S, you were here". We look up where we
 * predicted ourselves to be N ticks into that same move. Comparing the same moment means ping does
 * not matter. Any error is fixed at once in the real position, and blended away in the drawn one.
 */
export function createPrediction(start: Player) {
  let position: Point = { x: start.x, z: start.z };
  let drawnOffset: Point = { x: 0, z: 0 };
  let input: MoveInput = { x: 0, z: 0 };
  let seq = start.moveSeq;
  let moves: readonly { readonly seq: number; readonly at: number }[] = [{ seq, at: 0 }];
  let history: readonly Moment[] = [];

  function positionAt(time: number): Point {
    const next = history.findIndex((moment) => moment.at >= time);
    const after = history[next];
    const before = history[next - 1];
    if (!after) return position;
    if (!before) return after;
    const t = (time - before.at) / (after.at - before.at);
    return { x: before.x + (after.x - before.x) * t, z: before.z + (after.z - before.z) * t };
  }

  return {
    /** Starts a new move. Returns its number, to send along to the server. */
    setInput(next: MoveInput, now: number): number {
      input = next;
      seq += 1;
      moves = [...moves.filter((move) => now - move.at < MEMORY_MS).slice(-50), { seq, at: now }];
      // Pins down the turning point, which would otherwise fall between two frames.
      history = [...history, { ...position, at: now }];
      return seq;
    },

    reconcile(server: Player): void {
      const move = moves.find((each) => each.seq === server.moveSeq);
      if (!move) return;
      const predicted = positionAt(move.at + (server.moveTicks * 1000) / TICK_HZ);
      const dx = server.x - predicted.x;
      const dz = server.z - predicted.z;
      position = { x: position.x + dx, z: position.z + dz };
      history = history.map((moment) => ({ ...moment, x: moment.x + dx, z: moment.z + dz }));
      drawnOffset =
        Math.hypot(dx, dz) > SNAP_DISTANCE ? { x: 0, z: 0 } : { x: drawnOffset.x - dx, z: drawnOffset.z - dz };
    },

    /** Advances one frame and returns where to draw the player. */
    step(now: number, seconds: number, speed: number, solids?: readonly Box[]): Point {
      position = walk(position, input, speed, seconds, solids);
      history = [...history.filter((moment) => now - moment.at < MEMORY_MS), { ...position, at: now }];
      const keep = Math.exp(-SMOOTHING_RATE * seconds);
      drawnOffset = { x: drawnOffset.x * keep, z: drawnOffset.z * keep };
      return { x: position.x + drawnOffset.x, z: position.z + drawnOffset.z };
    },
  };
}

export type Prediction = ReturnType<typeof createPrediction>;
