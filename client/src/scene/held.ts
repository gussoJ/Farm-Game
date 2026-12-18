import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { BlueprintId, Buildable, CraftedWeapon, Tool } from "../../../shared/state";
import type { ItemKind, Items } from "./items";

/** In meters, as in hands.ts: to the farmer's left, up, and ahead. */
type Offset = readonly [left: number, up: number, ahead: number];

interface Grip {
  readonly item: ItemKind;
  /** What level 2 adds to it, and then level 3. */
  readonly better: readonly [ItemKind, ItemKind];
  /** What lies in it, ready to fly, and how long the next one takes to appear, in seconds. */
  readonly load: { readonly item: ItemKind; readonly at: Offset; readonly scale: number; readonly seconds: number };
  /** The right hand's grip, from the chest. Everything below is measured from there, along the weapon. */
  readonly at: Offset;
  readonly left: Offset;
  readonly muzzle: Offset;
  readonly scale: number;
  /** How far up it points, in radians. */
  readonly pitch: number;
  /**
   * A shot throws it back this far and turns it up this much, and then it takes this many seconds to settle.
   * `snap` sharpens the throw (higher is quicker), and `cock` tips the nose down in the middle of the settling, as when it is loaded again.
   */
  readonly recoil: { readonly back: number; readonly up: number; readonly seconds: number; readonly snap: number; readonly cock: number };
}

/** Every weapon held in two hands. shortcut: the blunderbuss is not in the rules yet; drop the union once CraftedWeapon has it. */
export type HeldWeapon = CraftedWeapon | "blunderbuss";

/** The crafted weapons, which take two hands. The Seed Shooter is part of the farmer's own model. */
const GRIPS: Readonly<Record<HeldWeapon, Grip>> = {
  crossbow: {
    item: "Crossbow",
    better: ["CrossbowII", "CrossbowIII"],
    load: { item: "CarrotBolt", at: [0, 0.23, 0.36], scale: 1, seconds: 0.28 },
    at: [-0.1, -0.12, 0.3],
    left: [0, -0.06, 0.4],
    muzzle: [0, 0.12, 0.95],
    scale: 0.92,
    pitch: 0.04,
    recoil: { back: 0.15, up: 0.12, seconds: 0.5, snap: 6, cock: 0.32 },
  },
  mortar: {
    item: "Mortar",
    better: ["MortarII", "MortarIII"],
    load: { item: "TomatoShot", at: [0, 0.05, 0.6], scale: 0.95, seconds: 0.75 },
    // Carried high against the chest, so the arms do not drag the farmer into a crouch as they run.
    at: [-0.15, -0.04, 0.26],
    left: [0.04, -0.06, 0.34],
    muzzle: [0, 0.04, 0.72],
    scale: 1,
    pitch: 0.38,
    recoil: { back: 0.34, up: 0.42, seconds: 0.62, snap: 1.6, cock: 0 },
  },
  // Held low at the hip, thrown far back and up by each shot, then slowly tipped down to load again.
  blunderbuss: {
    item: "Blunderbuss",
    better: ["BlunderbussII", "BlunderbussIII"],
    load: { item: "SeedLoad", at: [0, 0.02, 0.6], scale: 1, seconds: 1.1 },
    at: [-0.12, -0.2, 0.26],
    left: [0, -0.04, 0.3],
    muzzle: [0, 0.02, 0.74],
    scale: 1,
    pitch: 0.06,
    recoil: { back: 0.42, up: 0.62, seconds: 1.05, snap: 2.4, cock: 0.55 },
  },
};
/** A small one of whatever is about to be built, carried like a dish. */
export const CARRIED: Readonly<Record<Buildable, { readonly item: ItemKind; readonly scale: number }>> = {
  wall: { item: "WallWhole", scale: 0.4 },
  turret: { item: "Turret", scale: 0.24 },
  sprinkler: { item: "SprinklerHead", scale: 0.9 },
  glueTrap: { item: "GlueTray", scale: 0.4 },
  shellWall: { item: "ShellWall", scale: 0.4 },
};

/** What each blueprint adds to the thing that holds it. The field's stand beside the plots instead. */
export const FIT_ITEMS: Readonly<Record<BlueprintId, ItemKind | null>> = {
  ...{ twinBolts: "FitTwinBolts", barbed: "FitBarbed", sticky: "FitSticky", triple: "FitTriple", slugShot: "FitSlugShot", springStock: "FitSpringStock" },
  ...{ rapid: "FitRapid", marker: "FitMarker", watchman: "FitWatchman", grumpy: "FitGrumpy", bigPot: null, slowCooker: "FitSlowCooker" },
  ...{ rainBarrel: "RainBarrel", beehives: "Beehives" },
};

export const isCrafted = (tool: Tool | "blunderbuss"): tool is HeldWeapon => tool === "crossbow" || tool === "mortar" || tool === "blunderbuss";
/** The weapon models held in both hands. */
export const isHeldItem = (item: ItemKind): boolean => Object.values(GRIPS).some((grip) => grip.item === item);

/** A big weapon in both hands. `locate` turns an offset from the chest into a place in the world. */
export function createHeld(locate: (offset: Offset, into: Vector3) => Vector3) {
  const grip = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler();
  const part = new Vector3();
  const size = new Vector3();
  const matrix = new Matrix4();
  let weapon: HeldWeapon = "crossbow";
  let level = 1;
  let recoil = 0;
  /** Seconds since the last shot. */
  let rest = Infinity;

  const along = ([left, up, ahead]: Offset, into: Vector3): Vector3 =>
    into.set(left, up, ahead).multiplyScalar(GRIPS[weapon].scale).applyQuaternion(turn).add(grip);

  return {
    kick: (): void => {
      recoil = 1;
      rest = 0;
    },
    /** Puts the weapon where it belongs this frame, and the hands on it. */
    aim(tool: HeldWeapon, levels: Partial<Record<HeldWeapon, number>>, yaw: number, hands: { readonly left: Vector3; readonly right: Vector3 }, seconds: number): void {
      if (tool !== weapon) rest = Infinity;
      weapon = tool;
      level = levels[tool] ?? 1;
      const { at, left, pitch, recoil: kick } = GRIPS[weapon];
      rest += seconds;
      recoil = Math.max(0, recoil - seconds / kick.seconds);
      // Thrown back at once, then slowly brought forward again.
      const thrown = recoil ** kick.snap;
      const cocked = Math.sin(Math.PI * recoil) * kick.cock;
      turn.setFromEuler(euler.set(-pitch - kick.up * thrown + cocked, yaw, 0, "YXZ"));
      locate([at[0], at[1], at[2] - kick.back * thrown], grip);
      hands.right.copy(grip);
      along(left, hands.left);
    },
    muzzle: (into: Vector3): Vector3 => along(GRIPS[weapon].muzzle, into),
    /** `shown` can still be the weapon before this one, shrinking away. `fit` is what its blueprint adds. */
    draw(items: Items, shown: ItemKind, grown: number, fit: ItemKind | null = null): void {
      const { item, better, load, scale } = GRIPS[weapon];
      items.draw(shown, matrix.compose(grip, turn, size.setScalar(scale * grown)));
      if (shown !== item) return;
      for (const part of better.slice(0, Math.max(0, level - 1))) items.draw(part, matrix);
      if (fit) items.draw(fit, matrix);
      const loaded = Math.min(1, Math.max(0, rest / load.seconds - 1) * 5);
      if (loaded > 0) items.draw(load.item, matrix.compose(along(load.at, part), turn, size.setScalar(scale * load.scale * loaded * grown)));
    },
  };
}
