import { Matrix4, Quaternion, Vector3 } from "three";

export const HOP_SECONDS = 0.34;
const UP = new Vector3(0, 1, 0);
const place = new Vector3();
const turning = new Quaternion();
const size = new Vector3();
const matrix = new Matrix4();

/** Starts fast and lands softly. */
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;

export interface Hop {
  /** Where it was picked up, or null for something that was already there. */
  readonly from: Vector3 | null;
  /** From 0 to 1. */
  readonly progress: number;
}

export const LANDED: Hop = { from: null, progress: 1 };
export const hopFrom = (from: Vector3 | null): Hop => ({ from: from?.clone() ?? null, progress: 0 });
export const advance = (hop: Hop, seconds: number): Hop =>
  hop.progress === 1 ? hop : { ...hop, progress: Math.min(1, hop.progress + seconds / HOP_SECONDS) };

/** Where something is on its way to `to`: along a low arc, or growing in place if it came from nowhere. */
export function hopMatrix({ from, progress }: Hop, to: Vector3, turn: number, scale: number, height = 0.5): Matrix4 {
  const eased = easeOut(progress);
  if (from) place.lerpVectors(from, to, eased);
  else place.copy(to);
  place.y += Math.sin(Math.PI * eased) * (from ? height : 0);
  turning.setFromAxisAngle(UP, turn);
  return matrix.compose(place, turning, size.setScalar(scale * (from ? 1 : 0.3 + 0.7 * eased)));
}
