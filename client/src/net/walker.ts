import type { Action } from "../../../shared/actions";
import { type Box, canRoll, type Move, type Puddle, rollDirection } from "../../../shared/movement";
import type { MoveInput, Player, Point } from "../../../shared/state";
import { ROLL } from "../../../shared/tuning";
import { createPrediction, type Predicted } from "./prediction";

const STANDING: MoveInput = { x: 0, z: 0 };

/** What a press of the dodge key did. "tired" means too little stamina: a dry sound and a blink of the bar. */
export type RollAnswer = "rolled" | "remembered" | "tired" | "ignored";

/**
 * Turns held keys and dodges into numbered moves, sends them, and shows each one at once.
 * Messages go out only when something changes: a key, Shift, or a dodge.
 */
export function createWalker(start: Player, startedAt: number, send: (action: Action) => void) {
  const prediction = createPrediction(start, startedAt);
  let solids: readonly Box[] = [];
  let firing = false;
  let keys = STANDING;
  let sprint = false;
  let seq = start.moveSeq;
  let latest: Predicted | null = null;

  const now = (at: number): Predicted => prediction.frame(at, solids, firing);

  function go(input: MoveInput, roll: boolean, at: number): void {
    seq += 1;
    const move: Move = { ...input, seq, roll, sprint };
    const after = prediction.plan(move, at, solids, firing);
    send({ type: roll ? "roll" : "move", ...input, seq, sprint, after });
  }

  return {
    reconcile(server: Player, at: number): void {
      prediction.reconcile(server, at, solids, firing);
    },

    /** Call once a frame. `firing` is whether the trigger is held, which stops a sprint. */
    frame(at: number, ground: readonly Box[], isFiring: boolean): Predicted {
      solids = ground;
      firing = isFiring;
      latest = now(at);
      return latest;
    },

    press(next: MoveInput, at: number): void {
      if (next.x === keys.x && next.z === keys.z) return;
      keys = next;
      go(keys, false, at);
    },

    setSprint(held: boolean, at: number): void {
      if (held === sprint) return;
      sprint = held;
      go(keys, false, at);
    },

    /** Says what is held now, changed or not: a server joined again knows of no keys, and one that was out of reach missed them. */
    resend(next: MoveInput, held: boolean, at: number): void {
      keys = next;
      sprint = held;
      go(keys, false, at);
    },

    /** Dodges the way the player walks, or else the way they face. In the recovery of a dodge, it is remembered. */
    roll(facing: number, at: number): RollAnswer {
      const { state } = now(at);
      if (state.roll > 0 && state.roll < ROLL.recovery) return "ignored";
      if (state.roll === 0 && !canRoll(state)) return state.hp > 0 ? "tired" : "ignored";
      go(rollDirection(keys, facing), true, at);
      // What to do after it, so the server can start it on the very tick the dodge ends.
      go(keys, false, at);
      return state.roll > 0 ? "remembered" : "rolled";
    },

    /** Our own shot pushed us back. */
    kick: (by: Point, at: number): void => { prediction.kick(by, at); },

    /** Whether a push of ours is still waiting for the server to carry it. */
    isKicked: (): boolean => prediction.isKicked(),

    wet(puddles: readonly Puddle[]): void {
      prediction.wet(puddles);
    },

    /** The player as last drawn. */
    state: (): Player | null => latest?.state ?? null,
    error: prediction.error,
    largestCorrection: prediction.largestCorrection,
  };
}

export type Walker = ReturnType<typeof createWalker>;
