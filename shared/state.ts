import {
  CAN_USES,
  type CROPS,
  FIELD_COLUMNS,
  FIELD_ROWS,
  PLAYER_MAX_HP,
  type PLAYER_SLOTS,
  SPAWN_X,
  START_AMMO,
  START_SEEDS,
} from "./tuning";

export type Slot = (typeof PLAYER_SLOTS)[number];
export type Axis = -1 | 0 | 1;
export type CropId = keyof typeof CROPS;
export type Phase = "morning" | "day" | "dusk" | "night";
export type Tool = "seeds" | "can" | "shooter";

export interface Point {
  readonly x: number;
  readonly z: number;
}

/** Which way a player is trying to walk. +x is right, +z is toward the camera. */
export interface MoveInput {
  readonly x: Axis;
  readonly z: Axis;
}

export interface Tile {
  readonly crop: CropId | null;
  /** Watered days so far. */
  readonly grown: number;
  readonly watered: boolean;
}

export interface Slug extends Point {
  readonly id: number;
  readonly hp: number;
  /** Seconds spent eating the crop underneath. */
  readonly eating: number;
}

/** What happened since the day began. Shown in the morning. */
export interface Report {
  readonly harvested: number;
  readonly eaten: number;
  /** Extra crops lost because both players went down. */
  readonly trampled: number;
}

/** Everything that is saved. */
export interface Farm {
  readonly version: 1;
  readonly day: number;
  readonly phase: Phase;
  /** Seconds left in this phase. Morning has no timer, so it stays 0. */
  readonly secondsLeft: number;
  readonly seeds: number;
  readonly carrots: number;
  /** Carrot tops, the Seed Shooter's ammo. */
  readonly ammo: number;
  readonly tiles: readonly Tile[];
  readonly slugs: readonly Slug[];
  readonly slugsToCome: number;
  readonly nextSlugIn: number;
  readonly report: Report;
  readonly nextId: number;
  /** Random number state, saved so the same farm always plays out the same way. */
  readonly random: number;
}

export interface Player extends Point {
  readonly slot: Slot;
  readonly name: string;
  /** Aim direction in radians. 0 is +x, a quarter turn is +z. */
  readonly angle: number;
  readonly input: MoveInput;
  /** Number of the last move the server applied, and for how many ticks it has been walking that way. */
  readonly moveSeq: number;
  readonly moveTicks: number;
  readonly tool: Tool;
  /** 0 means downed. */
  readonly hp: number;
  /** Seconds of revive progress a partner has put in. */
  readonly revive: number;
  readonly reviving: boolean;
  readonly water: number;
  readonly firing: boolean;
  /** The trigger was pulled and has not fired yet. Keeps a tap shorter than a tick from being lost. */
  readonly tapped: boolean;
  readonly cooldown: number;
  readonly ready: boolean;
}

export interface Shot extends Point {
  readonly slot: Slot;
  readonly angle: number;
  /** Meters left to fly. */
  readonly range: number;
}

/** Things worth a sound or an effect. Sent once, never saved. */
export type GameEvent =
  | { readonly type: "planted" | "watered" | "harvested"; readonly slot: Slot; readonly tile: number }
  | { readonly type: "refilled" | "empty" | "downed" | "revived"; readonly slot: Slot }
  | { readonly type: "shot"; readonly slot: Slot; readonly x: number; readonly z: number; readonly angle: number }
  | { readonly type: "hit" | "killed"; readonly slug: number; readonly slot: Slot; readonly x: number; readonly z: number }
  | { readonly type: "eaten"; readonly tile: number };

export interface World {
  readonly farm: Farm;
  readonly players: readonly Player[];
  readonly shots: readonly Shot[];
  readonly events: readonly GameEvent[];
}

export const EMPTY_TILE: Tile = { crop: null, grown: 0, watered: false };
export const EMPTY_REPORT: Report = { harvested: 0, eaten: 0, trampled: 0 };

export function newFarm(random: number): Farm {
  return {
    version: 1,
    day: 1,
    phase: "morning",
    secondsLeft: 0,
    seeds: START_SEEDS,
    carrots: 0,
    ammo: START_AMMO,
    tiles: Array.from({ length: FIELD_COLUMNS * FIELD_ROWS }, () => EMPTY_TILE),
    slugs: [],
    slugsToCome: 0,
    nextSlugIn: 0,
    report: EMPTY_REPORT,
    nextId: 1,
    random,
  };
}

export function newPlayer(slot: Slot, name: string): Player {
  return {
    slot,
    name,
    x: SPAWN_X[slot],
    z: -2.5,
    angle: Math.PI / 2,
    input: { x: 0, z: 0 },
    moveSeq: 0,
    moveTicks: 0,
    tool: "seeds",
    hp: PLAYER_MAX_HP,
    revive: 0,
    reviving: false,
    water: CAN_USES,
    firing: false,
    tapped: false,
    cooldown: 0,
    ready: false,
  };
}

/** Like `map`, but returns the same array when nothing changed, so snapshots can skip it. */
export function mapChanged<T>(items: readonly T[], change: (item: T, index: number) => T): readonly T[] {
  const next = items.map(change);
  return next.every((item, index) => item === items[index]) ? items : next;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function nearest<T extends Point>(from: Point, options: readonly T[]): T | undefined {
  return options.reduce<T | undefined>(
    (best, option) => (best && distance(from, best) <= distance(from, option) ? best : option),
    undefined,
  );
}
