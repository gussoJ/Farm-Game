// The small signs that a knack of agility or strength just worked. They are told from how each farmer moves, so the partner's show too
// and the server says nothing more. The others show by what is there: Sweep as the boot, Run and gun as the dust of a sprint that goes on,
// Shoulder as a hit without a number, Last stand as a ring in combat.ts.
import { Vector3 } from "three";
import { squareCenter } from "../../../../shared/field";
import type { Body } from "../../../../shared/skills";
import { distance, type Point, type Slot, type Structure, type Tool } from "../../../../shared/state";
import { PLAYER_RADIUS, TILE_SIZE } from "../../../../shared/tuning";
import { GLOWING, PUFFS, SOLID } from "./bursts";
import type { Particles } from "./particles";

/** How high a farmer's feet go over the middle of a wall, and the top of the wall, in meters. */
const OVER_WALL = 1.05;
const WALL_TOP = 0.85;
/** Nobody stands closer to the middle of a wall than this, in meters. A hair less, so leaning on one is not over it. */
const EDGE = TILE_SIZE / 2 + PLAYER_RADIUS - 0.02;
/** Over a wall this far up is where the puff goes off, as a share of the way. */
const CLEARED = 0.3;
/** Meters between two heavy steps, and further than this in one frame is a correction and no step. */
const TREAD = { meters: 1.5, jump: 1 } as const;
/** Streaks a second round someone who was just helped up. */
const GUARDED = 26;
/** Waist height, in meters. */
const WAIST = 0.6;

/** What a frame tells of a farmer. */
export interface Mover extends Point {
  readonly slot: Slot;
  readonly rolling: boolean;
  /** Which tick of a dodge, or 0. */
  readonly dodge: number;
  readonly safe: boolean;
  readonly downed: boolean;
  readonly sprinting?: boolean;
  readonly tool: Tool;
  /** The doubled shot of a perfect dodge is in hand. */
  readonly empowered?: boolean;
  readonly knacks?: Body["knacks"];
}

export interface Sign extends Point {
  /** A wall is cleared, a dodge was paid for with the doubled shot, a heavy step, and a glint of safety round someone just helped up. */
  readonly kind: "cleared" | "flowed" | "trod" | "guarded";
  readonly slot: Slot;
}

/** How far over a wall, from 0 at its edge to 1 in its middle. */
function shareOver({ x, z }: Point, square: number): number {
  const middle = squareCenter(square);
  return Math.max(0, 1 - Math.max(Math.abs(x - middle.x), Math.abs(z - middle.z)) / EDGE);
}

const wallsOf = (structures: readonly Structure[]): readonly Structure[] => structures.filter(({ kind }) => kind === "wall");

/** Meters over the ground of a farmer here: only a dodge with Vault is ever over a wall, and it goes over in an arc. */
export function liftOver(spot: Point, structures: readonly Structure[]): number {
  const up = wallsOf(structures).reduce((sum, { square }) => sum + Math.sin((Math.PI / 2) * shareOver(spot, square)), 0);
  return OVER_WALL * Math.min(1, up);
}

/** What the last frame left of a farmer. */
interface Known {
  readonly mover: Mover;
  readonly flowing: boolean;
  /** The square of the wall they are over. */
  readonly over: number | null;
  /** Meters since the last heavy step. */
  readonly walked: number;
}

/** Notices what the knacks do, frame by frame. */
export function createKnackWatch() {
  let known: ReadonlyMap<Slot, Known> = new Map();
  /** Who was just helped up and has been safe since. */
  const helped = new Set<Slot>();

  function look(mover: Mover, walls: readonly Structure[], seconds: number): { readonly now: Known; readonly signs: readonly Sign[] } {
    const was = known.get(mover.slot);
    const { slot, x, z, rolling, dodge, sprinting, knacks, tool } = mover;
    const signs: Sign[] = [];
    const wall = rolling || was?.over != null ? walls.find(({ square }) => shareOver(mover, square) > CLEARED) : undefined;
    const over = wall?.square ?? null;
    if (over !== null && over !== was?.over) signs.push({ kind: "cleared", slot, ...squareCenter(over) });
    const starts = rolling && was !== undefined && (!was.mover.rolling || dodge < was.mover.dodge);
    const flowing = starts ? knacks?.flow === true && was.mover.empowered === true : rolling && was?.flowing === true;
    if (starts && flowing) signs.push({ kind: "flowed", slot, x, z });
    const step = was ? distance(was.mover, mover) : 0;
    const isHeavy = knacks?.strongBack === true && (tool === "mortar" || tool === "blunderbuss") && !rolling && !sprinting && !mover.downed;
    const walked = isHeavy && step < TREAD.jump ? (was?.walked ?? 0) + step : 0;
    const trod = walked >= TREAD.meters;
    if (trod) signs.push({ kind: "trod", slot, x, z });
    if (!mover.safe || mover.downed) helped.delete(slot);
    if (helped.has(slot) && Math.random() < GUARDED * seconds) signs.push({ kind: "guarded", slot, x, z });
    return { now: { mover, flowing, over, walked: trod ? 0 : walked }, signs };
  }

  return {
    /** Call once a frame with everyone on the farm. */
    see(movers: readonly Mover[], structures: readonly Structure[], seconds: number): readonly Sign[] {
      const walls = wallsOf(structures);
      const looks = movers.map((mover) => look(mover, walls, seconds));
      known = new Map(looks.map(({ now }) => [now.mover.slot, now]));
      return looks.flatMap(({ signs }) => signs);
    },
    /** This farmer was just helped up. */
    revived: (slot: Slot): void => {
      helped.add(slot);
    },
    /** This farmer's dodge was paid for with the doubled shot. */
    isFlowing: (slot: Slot): boolean => known.get(slot)?.flowing === true,
  };
}

interface Tools {
  readonly solid: Particles;
  readonly puffs: Particles;
  readonly glowing: Particles;
  /** The doubled shot is used up, so the barrel stops glowing. */
  readonly spent: (slot: Slot) => void;
}

/** Shows the signs, all from the game's own puffs and sparks. */
export function createKnackSigns({ solid, puffs, glowing, spent }: Tools) {
  const watch = createKnackWatch();
  const at = new Vector3();
  const show: Readonly<Record<Sign["kind"], (sign: Sign) => void>> = {
    cleared: ({ x, z }) => {
      puffs.emit(PUFFS.thud, at.set(x, WALL_TOP, z));
      solid.emit(SOLID.rind, at);
    },
    flowed: ({ slot, x, z }) => {
      spent(slot);
      glowing.emit(GLOWING.ready, at.set(x, WAIST, z));
    },
    trod: ({ x, z }) => {
      puffs.emit(PUFFS.tread, at.set(x, 0.12, z));
    },
    guarded: ({ x, z }) => {
      glowing.emit(GLOWING.guarded, at.set(x, 0.1, z));
    },
  };
  return {
    revived: watch.revived,
    isFlowing: watch.isFlowing,
    update(movers: readonly Mover[], structures: readonly Structure[], seconds: number): void {
      for (const sign of watch.see(movers, structures, seconds)) show[sign.kind](sign);
    },
  };
}
