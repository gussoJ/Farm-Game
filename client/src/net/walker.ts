import type { Action } from "../../../shared/actions";
import { type Box, rollDirection } from "../../../shared/movement";
import type { MoveInput, Player, Point } from "../../../shared/state";
import { ROLL, TICK_HZ } from "../../../shared/tuning";
import { createPrediction } from "./prediction";

const ROLL_MS = (ROLL.ticks * 1000) / TICK_HZ;
const STANDING: MoveInput = { x: 0, z: 0 };

/** What decides how far a step goes. */
export interface Ground {
  /** Walking speed right now, in meters per second. */
  readonly speed: number;
  /** Everything that cannot be walked through. */
  readonly solids: readonly Box[];
}

/**
 * Turns held keys and rolls into numbered moves, and shows each one at once.
 * A roll is a move of its own. When its time is up the keys start the next one, at that exact moment.
 */
export function createWalker(start: Player, startedAt: number, send: (action: Action) => void) {
  const prediction = createPrediction(start);
  let ground: Ground = { speed: 0, solids: [] };
  let keys = STANDING;
  let rollEnds: number | null = null;
  /** The server remembers the last roll through a reconnect, and refuses the next one until it has been rested off. */
  let rolledAt = startedAt - (ROLL.cooldown - start.rollCooldown) * 1000;
  let last = startedAt;

  function land(end: number): void {
    prediction.step(end, (end - last) / 1000, ROLL.speed, ground.solids);
    last = end;
    rollEnds = null;
    send({ type: "move", ...keys, seq: prediction.setInput(keys, last) });
  }

  /** Brings the prediction up to `now`. Needed before every new move, or that move would also cover the time before it. */
  function advance(now: number): Point {
    if (rollEnds !== null && now >= rollEnds) land(rollEnds);
    const until = Math.max(last, now);
    const drawn = prediction.step(until, (until - last) / 1000, rollEnds === null ? ground.speed : ROLL.speed, ground.solids);
    last = until;
    return drawn;
  }

  return {
    reconcile: (server: Player): void => {
      prediction.reconcile(server);
    },

    /** Call once a frame. Returns where to draw the player. */
    frame(now: number, next: Ground): Point {
      ground = next;
      return advance(now);
    },

    press(next: MoveInput, now: number): void {
      advance(now);
      keys = next;
      // While rolling, keys wait for the landing.
      if (rollEnds === null) send({ type: "move", ...next, seq: prediction.setInput(next, now) });
    },

    /** Rolls the way the player walks, or else the way they face. Does nothing while still catching their breath. */
    roll(facing: number, now: number): void {
      if (now - rolledAt < ROLL.cooldown * 1000) return;
      advance(now);
      const direction = rollDirection(keys, facing);
      rolledAt = now;
      rollEnds = now + ROLL_MS;
      send({ type: "roll", ...direction, seq: prediction.setInput(direction, now) });
    },

    isRolling: (): boolean => rollEnds !== null,
  };
}

export type Walker = ReturnType<typeof createWalker>;
