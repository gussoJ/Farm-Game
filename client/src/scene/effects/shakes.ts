import { type Shake, STRONGEST } from "./feel";

/** How the view shakes for the things phase 21 names and a mole coming up, each a little differently. Only pictures read these, so they are not in shared/tuning.ts. */
export const SHAKES = {
  /** The blunderbuss going off in one's own hands: the hardest of all, a fast rattle over in a quarter of a second. */
  blunderbuss: { strength: STRONGEST, seconds: 0.36, rate: 14, bob: 0.4 },
  /** A mortar burst: a slower roll that takes the longest to settle. */
  burst: { strength: 1.08, seconds: 0.6, rate: 8, bob: 0.55 },
  /** A beetle's slam: the ground jumps, so the view goes up and down only. */
  slam: { strength: 1.2, seconds: 0.5, rate: 10, bob: 1 },
  /** A mole breaking through: a small bump from below, for whoever stands near. */
  surfaced: { strength: 0.45, seconds: 0.3, rate: 9, bob: 0.9 },
  /** Any hit taken: one short snap, nearly all of it sideways. */
  hurt: { strength: 1, seconds: 0.24, rate: 13, bob: 0.1 },
} as const satisfies Readonly<Record<string, Shake>>;

/** Meters from this player within which a burst or a slam shakes in full, and from which it no longer shakes at all. */
export const NEARBY = { full: 2.5, none: 11 } as const;

/** A shake as it is felt this many meters from where it happened: weaker with every meter, and no longer. */
export function felt(shake: Shake, meters: number): Shake {
  const share = Math.min(1, Math.max(0, (NEARBY.none - meters) / (NEARBY.none - NEARBY.full)));
  return share === 1 ? shake : { ...shake, strength: shake.strength * share };
}
