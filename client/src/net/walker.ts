import type { Action } from "../../../shared/actions";
import { type Box, canRoll, type Move, type Puddle, rollDirection } from "../../../shared/movement";
import { type Body, USUAL_BODY } from "../../../shared/skills";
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
  let body = USUAL_BODY;
  let keys = STANDING;
  let sprint = false;
  let seq = start.moveSeq;
  let latest: Predicted | null = null;

  const now = (at: number): Predicted => prediction.frame(at, solids);

  function go(input: MoveInput, roll: boolean, at: number): void {
    seq += 1;
    const move: Move = { ...input, seq, roll, sprint };
    const after = prediction.plan(move, at, solids);
    send({ type: roll ? "roll" : "move", ...input, seq, sprint, after });
  }

  return {
    reconcile(server: Player, at: number): void {
      prediction.reconcile(server, at, solids);
    },

    /** Call once a frame. */
    frame(at: number, ground: readonly Box[]): Predicted {
      solids = ground;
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
      if (state.roll === 0 && !canRoll(state, body)) return state.hp > 0 ? "tired" : "ignored";
      go(rollDirection(keys, facing), true, at);
      // What to do after it, so the server can start it on the very tick the dodge ends.
      go(keys, false, at);
      return state.roll > 0 ? "remembered" : "rolled";
    },

    /**
     * A spring stock's shot along `angle`: sent as a move, so the throw back is shown at once and the server times it the
     * same. False if no throw can start now: in a dodge or a throw, or down.
     */
    spring(angle: number, at: number): boolean {
      const { state } = now(at);
      if (state.roll > 0 || state.hp === 0) return false;
      seq += 1;
      const move: Move = { ...rollDirection(STANDING, angle + Math.PI), seq, roll: true, sprint, thrown: true };
      const after = prediction.plan(move, at, solids);
      send({ type: "spring", seq, angle, sprint, after });
      go(keys, false, at);
      return true;
    },

    /** Our own shot pushed us back. */
    kick: (by: Point, at: number): void => { prediction.kick(by, at); },

    /** Whether a push of ours is still waiting for the server to carry it. */
    isKicked: (): boolean => prediction.isKicked(),

    wet(puddles: readonly Puddle[]): void {
      prediction.wet(puddles);
    },

    calm(now: boolean): void {
      prediction.calm(now);
    },

    body(now: Body): void {
      body = now;
      prediction.body(now);
    },

    /** The player as last drawn. */
    state: (): Player | null => latest?.state ?? null,
    error: prediction.error,
    largestCorrection: prediction.largestCorrection,
  };
}

export type Walker = ReturnType<typeof createWalker>;
