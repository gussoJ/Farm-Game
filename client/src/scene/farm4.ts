import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { tileCenter } from "../../../shared/field";
import type { Clearing, Farm, Material, Point, Slot, Tile } from "../../../shared/state";
import { CLEARING, PLOT_COLUMNS, PLOT_ROWS, TILE_SIZE } from "../../../shared/tuning";
import { PLOTS } from "../../../shared/world";
import { hash } from "../art/noise";
import { createDrops } from "./drops";
import { FIT_ITEMS } from "./held";
import type { Items } from "./items";

// shortcut: what blueprints do to enemies is not in the rules yet. These optional fields stand in until Slug, Crow, Beetle and Spitter have them.
export interface Marks {
  /** Hit by a Seed Shooter with the marker: the partner's shots do more. The slot that marked it. */
  readonly marked?: Slot | null;
  /** Seconds left of bleeding from a barbed bolt. */
  readonly bleeding?: number;
  /** Seconds until a sticky tomato bursts inside its shell. */
  readonly sticky?: number;
}

/** An enemy as this file needs it: where it is, how high, and its marks. */
export type Marked = Point & Marks & { readonly height?: number };

export interface Farm4State {
  readonly tiles: readonly Tile[];
  readonly land: Farm["land"] | undefined;
  readonly fitted: Farm["fitted"] | undefined;
  readonly clearing: readonly Clearing[];
  readonly enemies: readonly Marked[];
}

interface Air {
  /** Where a farmer's hands are. */
  readonly hands: (slot: Slot, target: Vector3) => Vector3;
  /** A drop reached the hands. */
  readonly caught: (at: Vector3, material: Material) => void;
  /** Weeds fly off a tile being cleared. Called every frame while it lasts. */
  readonly weeding: (at: Point, seconds: number) => void;
  /** Drops off a bleeding enemy. Called every frame while it lasts. */
  readonly bleed: (at: Point, seconds: number) => void;
}

/** Weeds shake harder the longer they are pulled at, and shrink in the last part. */
const WEEDS = { shake: 0.25, rate: 26, shrinkFrom: 0.55, size: 1.1 } as const;
/** The field's fitting stands just off the corner of each plot, in meters. */
const FIELD_FIT = { x: (PLOT_COLUMNS / 2) * TILE_SIZE + 0.55, z: -(PLOT_ROWS / 2) * TILE_SIZE + 0.2 } as const;
/** A mark floats over its enemy: how high, how big, how it bobs. A sticky tomato clings at mid height and pulses. */
const MARK = { height: 1.35, size: 1.7, bob: 0.08, rate: 4 } as const;
const STICKY = { height: 0.45, size: 0.9, pulse: 0.12, rate: 9 } as const;

/** The pictures of phase 4 that are not part of anything else: weeds, the field's fitting, drops and marks on enemies. */
export function createFarm4(items: Items, air: Air) {
  const drops = createDrops(air.hands, air.caught);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const euler = new Euler();
  const at = new Vector3();
  const size = new Vector3();
  let clock = 0;

  const put = (kind: Parameters<Items["draw"]>[0], spot: Point, y: number, yaw: number, scale: number, tip = 0): void => {
    items.draw(kind, matrix.compose(at.set(spot.x, y, spot.z), turn.setFromEuler(euler.set(tip, yaw, 0)), size.setScalar(scale)));
  };

  function weeds({ tiles, clearing }: Farm4State, seconds: number): void {
    tiles.forEach((tile, index) => {
      if (!tile.overgrown) return;
      const spot = tileCenter(index);
      const pulled = clearing.find((each) => each.tile === index);
      const share = pulled ? Math.min(1, pulled.seconds / CLEARING.seconds) : 0;
      const shrink = 1 - Math.max(0, (share - WEEDS.shrinkFrom) / (1 - WEEDS.shrinkFrom));
      const tip = pulled ? Math.sin(clock * WEEDS.rate) * WEEDS.shake * (0.4 + share) : 0;
      if (pulled) air.weeding(spot, seconds);
      put("Weeds", spot, 0, hash(index, 31) * Math.PI * 2, WEEDS.size * shrink, tip);
    });
  }

  function fieldFit({ land, fitted }: Farm4State): void {
    const blueprint = fitted?.field;
    const item = blueprint ? FIT_ITEMS[blueprint] : null;
    if (!item) return;
    for (const plot of PLOTS) {
      if (plot.zone !== "home" && !land?.[plot.zone]) continue;
      put(item, { x: plot.x - FIELD_FIT.x, z: plot.z + FIELD_FIT.z }, 0, hash(plot.first, 32) * 0.6, 1);
    }
  }

  function marks(enemies: readonly Marked[], seconds: number): void {
    for (const enemy of enemies) {
      const lift = enemy.height ?? 0;
      if (enemy.marked !== undefined && enemy.marked !== null) put("FitMarker", enemy, lift + MARK.height + Math.sin(clock * MARK.rate) * MARK.bob, clock * 1.5, MARK.size);
      if ((enemy.sticky ?? 0) > 0) put("FitSticky", enemy, lift + STICKY.height, 0, STICKY.size * (1 + Math.sin(clock * STICKY.rate) * STICKY.pulse), -Math.PI / 2);
      if ((enemy.bleeding ?? 0) > 0) air.bleed(enemy, seconds);
    }
  }

  return {
    /** Something an enemy left flies to whoever earned it. */
    gained(material: Material, where: Point, slot: Slot): void {
      drops.add(material, where, slot);
    },
    update(state: Farm4State, seconds: number): void {
      clock += seconds;
      weeds(state, seconds);
      fieldFit(state);
      marks(state.enemies, seconds);
      drops.update(items, seconds);
    },
    reset(): void {
      drops.reset();
    },
  };
}
