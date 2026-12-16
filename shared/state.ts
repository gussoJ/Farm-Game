import { orderFor } from "./economy";
import {
  CAN_USES,
  CROPS,
  type DISHES,
  FIELD_COLUMNS,
  FIELD_ROWS,
  PLAYER_MAX_HP,
  type PLAYER_SLOTS,
  KITCHEN,
  SPAWN_X,
  START_AMMO,
  START_CARROTS,
  START_MONEY,
  START_PLANTED,
  START_SEEDS,
} from "./tuning";

export type Slot = (typeof PLAYER_SLOTS)[number];
export type Axis = -1 | 0 | 1;
export type CropId = keyof typeof CROPS;
export type DishId = keyof typeof DISHES;
export type CropCounts = Readonly<Record<CropId, number>>;
export type DishCounts = Readonly<Record<DishId, number>>;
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
  /** Has eaten its one crop and is on its way off the farm. */
  readonly full: boolean;
}

/** A dish in a player's hands, either chopped or cooked. */
export interface Carried {
  readonly dish: DishId;
  readonly cooked: boolean;
}

/** A dish on a stove, and how long it has been there. */
export interface Pot {
  readonly dish: DishId;
  readonly seconds: number;
}

/** What happened since the day began. Shown in the morning. */
export interface Report {
  readonly harvested: number;
  readonly eaten: number;
  /** Extra crops lost because both players went down. */
  readonly trampled: number;
  readonly burnt: number;
  /** Paid for dishes, without the tip. */
  readonly earned: number;
  readonly tips: number;
  /** Null until the day's order is settled. */
  readonly orderMet: boolean | null;
  /** The streak ended in a raise. */
  readonly raised: boolean;
}

/** Everything that is saved. */
export interface Farm {
  readonly version: 2;
  readonly day: number;
  readonly phase: Phase;
  /** Seconds left in this phase. Morning has no timer, so it stays 0. */
  readonly secondsLeft: number;
  readonly money: number;
  /** How often the base pay was raised. Never goes down. */
  readonly raises: number;
  /** Full orders in a row since the last raise. */
  readonly streak: number;
  readonly seeds: CropCounts;
  readonly crops: CropCounts;
  /** Carrot tops, tomato vines and pumpkin seeds. Any of them works as ammo for the Seed Shooter. */
  readonly byproducts: CropCounts;
  /** Today's order. */
  readonly order: DishCounts;
  /** Dishes handed over today, before or after the van came. */
  readonly crate: DishCounts;
  readonly stoves: readonly (Pot | null)[];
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
  readonly carrying: Carried | null;
  /** The dish being chopped, and for how long so far. */
  readonly chopping: Pot | null;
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
  | { readonly type: "planted" | "watered"; readonly slot: Slot; readonly tile: number }
  | { readonly type: "harvested"; readonly slot: Slot; readonly tile: number; readonly crop: CropId }
  | { readonly type: "chopped"; readonly slot: Slot; readonly dish: DishId }
  /** A dish went on a stove, or came off it. */
  | { readonly type: "cooking" | "taken"; readonly slot: Slot; readonly stove: number; readonly dish: DishId }
  /** A dish is done, or was forgotten until it burnt. */
  | { readonly type: "done" | "burnt"; readonly stove: number }
  /** `paid` is 0 while the dish waits in the crate for the van. */
  | { readonly type: "delivered"; readonly slot: Slot; readonly dish: DishId; readonly paid: number }
  | { readonly type: "vanArrived"; readonly paid: number; readonly tip: number }
  | { readonly type: "vanLeft"; readonly orderMet: boolean; readonly raised: boolean }
  | { readonly type: "bought"; readonly slot: Slot; readonly crop: CropId; readonly count: number }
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
export const EMPTY_REPORT: Report = {
  harvested: 0,
  eaten: 0,
  trampled: 0,
  burnt: 0,
  earned: 0,
  tips: 0,
  orderMet: null,
  raised: false,
};
export const NO_CROPS: CropCounts = { carrot: 0, tomato: 0, pumpkin: 0 };
export const NO_DISHES: DishCounts = { soup: 0, sauce: 0, pie: 0 };
export const COLD_STOVES: readonly null[] = KITCHEN.stoves.map(() => null);

export function newFarm(seed: number): Farm {
  const [order, random] = orderFor(1, seed);
  return {
    version: 2,
    day: 1,
    phase: "morning",
    secondsLeft: 0,
    money: START_MONEY,
    raises: 0,
    streak: 0,
    seeds: { ...NO_CROPS, carrot: START_SEEDS },
    crops: { ...NO_CROPS, carrot: START_CARROTS },
    byproducts: { ...NO_CROPS, carrot: START_AMMO },
    order,
    crate: NO_DISHES,
    stoves: COLD_STOVES,
    tiles: Array.from({ length: FIELD_COLUMNS * FIELD_ROWS }, (_, index) =>
      index < START_PLANTED ? { ...EMPTY_TILE, crop: "carrot", grown: CROPS.carrot.days - 1 } : EMPTY_TILE,
    ),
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
    carrying: null,
    chopping: null,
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

export function total(counts: Readonly<Record<string, number>>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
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
