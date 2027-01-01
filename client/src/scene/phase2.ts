import type { View } from "../../../shared/snapshot";
import type { Beetle, EnemyKind, GameEvent, Harvester, Lob, Mole, Patch as Lying, Point, Spitter } from "../../../shared/state";
import { BEETLE, IRONBACK, POISE, SPITTER } from "../../../shared/tuning";

export type { Lob } from "../../../shared/state";
export type BeetleAct = Beetle["act"] | "staggered";
export type SpitterAct = Spitter["act"] | "staggered";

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

export interface MoleState extends Enemy {
  readonly act: Mole["act"] | "staggered";
  readonly goal: Mole["goal"];
}

/** Not drawn yet: harvester pests are in the frame, and nothing reads them. */
export interface HarvesterState extends Enemy {
  readonly act: Harvester["act"] | "staggered";
  readonly loot: Harvester["loot"];
  /** It carries a gold sack. */
  readonly loaded?: boolean;
}

/** A patch on the ground that slows, as the rules have it, with how long it has lain. */
export type Patch = Omit<Lying, "dries"> & { readonly since: number };

/** How long each patch has lain, from the night's clock. */
export function lying(patches: readonly Lying[], secondsLeft: number): readonly Patch[] {
  return patches.map(({ dries, ...patch }) => ({ ...patch, since: patch.seconds - (secondsLeft - dries) }));
}

export interface Phase2State {
  readonly beetles: readonly BeetleState[];
  readonly spitters: readonly SpitterState[];
  readonly moles: readonly MoleState[];
  readonly harvesters: readonly HarvesterState[];
  readonly globs: readonly Lob[];
  readonly clods: readonly Lob[];
  readonly patches: readonly Patch[];
}

export const NO_PHASE2: Phase2State = { beetles: [], spitters: [], moles: [], harvesters: [], globs: [], clods: [], patches: [] };

/** A staggered enemy shows it, whatever the rules have it doing underneath. */
function pictured<T extends Beetle | Spitter | Mole | Harvester>(enemy: T, most: number, spot: Point) {
  const staggered = (enemy.staggered ?? 0) > 0;
  return { ...enemy, ...spot, act: staggered ? ("staggered" as const) : enemy.act, since: staggered ? POISE.stagger - (enemy.staggered ?? 0) : enemy.since, poise: enemy.poise ?? most, maxPoise: most };
}

/** Beetles, spitters, what they throw and the puddles, as the pictures want them. `spotOf` is where each is drawn now. */
export function phase2Of(view: Pick<View, "beetles" | "spitters" | "moles" | "harvesters" | "lobs" | "patches" | "secondsLeft">, spotOf: (enemy: Point & { readonly id: number }) => Point): Phase2State {
  return {
    beetles: view.beetles.map((beetle) => pictured(beetle, POISE.most.beetle, spotOf(beetle))),
    spitters: view.spitters.map((spitter) => pictured(spitter, POISE.most.spitter, spotOf(spitter))),
    moles: view.moles.map((mole) => pictured(mole, POISE.most.mole, spotOf(mole))),
    harvesters: view.harvesters.map((harvester) => pictured(harvester, POISE.most.harvester, spotOf(harvester))),
    globs: view.lobs.filter((lob) => lob.kind === "glob"),
    clods: view.lobs.filter((lob) => lob.kind === "clod"),
    patches: lying(view.patches, view.secondsLeft),
  };
}

/** The pests with a picture, a bar and effects of their own. The slug and the crow have theirs elsewhere. */
export type Heavy = Extract<EnemyKind, "beetle" | "spitter" | "mole">;
export const isHeavy = (enemy: EnemyKind): enemy is Heavy => enemy === "beetle" || enemy === "spitter" || enemy === "mole";

/** What happened, as far as the pictures care. `weak` is a hit on a weak point, `armored` one that did nothing, `through` one that armor did not stop. */
export type Phase2Event =
  | ({ readonly type: "struck"; readonly enemy: Heavy; readonly id: number; readonly damage: number; readonly angle: number; readonly weak: boolean; readonly armored: boolean; readonly through: boolean } & Point)
  | ({ readonly type: "felled"; readonly enemy: Heavy; readonly id: number; readonly angle: number; readonly finished: boolean; readonly to?: Point } & Point)
  | Extract<GameEvent, { type: "finish" | "perfectDodge" | "ricochet" | "splashed" | "slammed" | "crashed" | "surfaced" | "gnawed" | "burrowed" }>;

/**
 * The picture's own event for a game event, if it has one. A beetle, a spitter or a mole dies by a finishing blow when the
 * `finish` came first in the same batch, so `finishing` remembers those ids.
 */
export function phase2EventOf(event: GameEvent, finishing: Set<number>): Phase2Event | null {
  switch (event.type) {
    case "hit":
    case "killed": {
      const { enemy } = event;
      if (!isHeavy(enemy)) return null;
      const { id, angle, x, z } = event;
      // Any blow ends the boot's claim: a beetle it left standing dies later like any other.
      const finished = finishing.delete(id);
      if (event.type === "hit") return { type: "struck", enemy, id, angle, x, z, damage: event.damage, weak: event.weak, armored: event.armored, through: event.through === true };
      return { type: "felled", enemy, id, angle, x, z, finished, ...(event.to && { to: event.to }) };
    }
    case "finish":
      finishing.add(event.id);
      return event;
    case "perfectDodge":
    case "ricochet":
    case "splashed":
    case "slammed":
    case "crashed":
    case "surfaced":
    case "gnawed":
    case "burrowed":
      return event;
    default:
      return null;
  }
}

/** Seconds and meters of each attack, read from the rules so every warning is exactly as long, wide and quick as the hurt. */
export const BEETLE_ATTACK = {
  scrape: BEETLE.scrapeSeconds,
  lock: BEETLE.lockSeconds,
  reach: BEETLE.chargeMeters,
  charge: BEETLE.chargeMeters / BEETLE.chargeSpeed,
  /** Half the width of the charge, Old Ironback's and others'. */
  radius: BEETLE.radius,
  elite: IRONBACK.scale,
  slam: BEETLE.raiseSeconds,
  ring: BEETLE.slamRadius,
  open: BEETLE.openSeconds,
  flipped: BEETLE.flippedSeconds,
  stagger: POISE.stagger,
} as const;
export const SPITTER_ATTACK = { swell: SPITTER.swellSeconds, flight: SPITTER.flightSeconds, ring: SPITTER.globRadius, puddle: SPITTER.puddleSeconds, stagger: POISE.stagger } as const;
export const CLOD_RING = IRONBACK.clodRadius;
