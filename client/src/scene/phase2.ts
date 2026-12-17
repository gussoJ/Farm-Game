import type { Point, Slot } from "../../../shared/state";

// shortcut: the phase 2 states and timings of docs/PHASE2.md, for the picture only. Replace with the rules' own types and shared/tuning.ts once they exist.

export type BeetleAct = "march" | "scrape" | "charge" | "flipped" | "raise" | "slam" | "open" | "staggered" | "hurt" | "dig";
export type SpitterAct = "creep" | "back" | "swell" | "spit" | "staggered" | "hurt";

interface Enemy extends Point {
  readonly id: number;
  /** Seconds into the act, as the rules last had it. */
  readonly since: number;
  /** Which way it faces, or charges, in radians as in the rules. */
  readonly angle: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly poise: number;
  readonly maxPoise: number;
}

export interface BeetleState extends Enemy {
  readonly act: BeetleAct;
  /** Old Ironback. */
  readonly elite: boolean;
}

export interface SpitterState extends Enemy {
  readonly act: SpitterAct;
}

/** Something thrown in an arc: a spitter's glob, or a clod from Old Ironback. */
export interface Lob {
  readonly id: number;
  readonly from: Point;
  readonly to: Point;
  readonly since: number;
  readonly seconds: number;
}

/** A patch on the ground that slows: a spitter's puddle or a mortar's pulp. */
export interface Patch extends Point {
  readonly id: number;
  readonly kind: "spit" | "pulp";
  readonly since: number;
  readonly seconds: number;
}

export interface Phase2State {
  readonly beetles: readonly BeetleState[];
  readonly spitters: readonly SpitterState[];
  readonly globs: readonly Lob[];
  readonly clods: readonly Lob[];
  readonly patches: readonly Patch[];
}

export const NO_PHASE2: Phase2State = { beetles: [], spitters: [], globs: [], clods: [], patches: [] };

/** What happened, as far as the pictures care. `weak` is a hit on a weak point, `armored` one that did nothing. */
export type Phase2Event =
  | ({ readonly type: "struck"; readonly enemy: "beetle" | "spitter"; readonly id: number; readonly damage: number; readonly angle: number; readonly weak: boolean; readonly armored: boolean } & Point)
  | ({ readonly type: "felled"; readonly enemy: "beetle" | "spitter"; readonly id: number; readonly angle: number; readonly finished: boolean } & Point)
  | { readonly type: "finish"; readonly slot: Slot; readonly id: number }
  | { readonly type: "perfectDodge"; readonly slot: Slot }
  | ({ readonly type: "splashed"; readonly id: number } & Point)
  | ({ readonly type: "slammed"; readonly id: number } & Point)
  | ({ readonly type: "crashed"; readonly id: number } & Point)
  | ({ readonly type: "ricochet"; readonly from: Point; readonly to: Point } & Point);

/** Seconds and meters of each attack, as docs/PHASE2.md has them. */
export const BEETLE_ATTACK = { scrape: 0.9, lock: 0.5, reach: 9, charge: 9 / 8, width: 1.4, slam: 0.8, ring: 2.2, open: 1.2, flipped: 3, stagger: 1.8 } as const;
export const SPITTER_ATTACK = { swell: 0.8, flight: 0.9, ring: 1.1, puddle: 3, stagger: 1.8 } as const;
export const FINISH_SECONDS = 0.4;
export const PERFECT_DODGE_SECONDS = 0.15;
/** The Pumpkin Blunderbuss: seeds a shot (and two more at level 2), cone half-width in radians, meters, seconds between shots, and how fast the seeds fly. */
export const BLUNDERBUSS = { seeds: 7, extra: 2, cone: 0.38, range: 4.5, kick: 0.5, reload: 1.1, speed: 22 } as const;
