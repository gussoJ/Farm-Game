import { type Color, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { TOY, TOY_PIECES } from "../art/toy";
import type { Items } from "./items";
import { RESTING, type SwingPose } from "./swing";
import { createWobble } from "./wobble";

/** In meters, as in hands.ts: to the farmer's left, up, and ahead. */
type Offset = readonly [left: number, up: number, ahead: number];

/** Held like a sword: out and up to the right at rest, not so far up that the camera looks along it, and flat across the body with the force of a swing. In radians. */
const HELD = { rest: { out: 0.95, up: 0.5 }, swung: { out: 1.35, up: -0.1 } } as const;
/** The hand goes round the body with the toy: how far out, and how high at rest and in a swing, from the chest in meters. */
const HAND = { round: 0.4, ahead: 0.14, rest: -0.12, swung: 0.02 } as const;
/** Meters from its foot to the hand. */
const GRIP = 0.17;
/** How big it is at each level: another one found is a bigger one. */
const SIZES = [1, 1.1, 1.22] as const;
/** It droops by its own weight, in radians, and a step up or down bends it by this much a meter. */
const DROOP = 0.22;
const BOUNCE = 3;

const step = new Matrix4();
const turning = new Quaternion();
const angles = new Euler();
const joint = new Vector3();
const ONE = new Vector3(1, 1, 1);

/** Draws the rubber rod from `foot`, a matrix that points it along +z, bent `sideways` and `down` over its whole length. Leaves `foot` at its end. */
export function drawToy(items: Items, foot: Matrix4, sideways: number, down: number, tint?: Color): Matrix4 {
  const joints = TOY.pieces - 1;
  turning.setFromEuler(angles.set(down / joints, sideways / joints, 0));
  step.compose(joint.set(0, 0, TOY.length), turning, ONE);
  for (const piece of TOY_PIECES) {
    items.draw(piece, foot, tint);
    foot.multiply(step);
  }
  return foot;
}

const between = (from: number, to: number, share: number): number => from + (to - from) * share;

/** The Pink Wobbler in one farmer's hand. `locate` turns an offset from the chest into a place in the world. */
export function createToyInHand(locate: (offset: Offset, into: Vector3) => Vector3) {
  const [sideways, down] = [createWobble(), createWobble()];
  const turn = new Quaternion();
  const euler = new Euler();
  const matrix = new Matrix4();
  const spot = new Vector3();
  const back = new Vector3();
  const end = new Vector3();
  let bend = { sideways: 0, down: DROOP };
  let last: { readonly yaw: number; readonly pitch: number; readonly height: number } | null = null;

  return {
    /** Puts the toy where it belongs this frame, bends it, and tells the right hand where to go. */
    aim(yaw: number, hand: Vector3, seconds: number, { across, force }: SwingPose = RESTING): void {
      const out = across * between(HELD.rest.out, HELD.swung.out, force);
      const pitch = -between(HELD.rest.up, HELD.swung.up, force);
      locate([-Math.sin(out) * HAND.round, between(HAND.rest, HAND.swung, force), HAND.ahead + Math.cos(out) * HAND.round], hand);
      const now = { yaw: yaw - out, pitch, height: hand.y };
      const turned = last ? Math.atan2(Math.sin(now.yaw - last.yaw), Math.cos(now.yaw - last.yaw)) : 0;
      const lifted = last ? now.pitch - last.pitch - (now.height - last.height) * BOUNCE : 0;
      last = now;
      bend = { sideways: sideways.step(turned, seconds), down: down.step(lifted, seconds) + DROOP };
      turn.setFromEuler(euler.set(pitch, now.yaw, 0, "YXZ"));
    },
    /** `wrist` is where the hand really got to, so the toy never leaves it. `grown` is its size while it is taken up or put away. */
    draw(items: Items, wrist: Vector3, level: number, grown: number): void {
      const size = (SIZES[level - 1] ?? 1) * grown;
      back.set(0, 0, -GRIP * size).applyQuaternion(turn);
      matrix.compose(spot.copy(wrist).add(back), turn, joint.setScalar(size));
      end.setFromMatrixPosition(drawToy(items, matrix, bend.sideways, bend.down));
    },
    /** Where its end was when it was last drawn. */
    tip: (into: Vector3): Vector3 => into.copy(end),
    reset(): void {
      last = null;
    },
  };
}
