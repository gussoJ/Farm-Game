import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { BlueprintId, Buildable, CraftedWeapon, Tool } from "../../../shared/state";
import type { ItemKind, Items } from "./items";
import { type Pose, READY } from "./reload";

/** In meters, as in hands.ts: to the farmer's left, up, and ahead. */
type Offset = readonly [left: number, up: number, ahead: number];

/** A weapon moved out of its aim: back and up in meters, and its nose turned up in radians. */
interface Shift {
  readonly back: number;
  readonly lift: number;
  readonly up: number;
}

interface Grip {
  readonly item: ItemKind;
  /** The same weapon as it is drawn in the hands: what stays in the right hand, and what swings away from it when it breaks open. */
  readonly fixed: ItemKind;
  readonly swings?: ItemKind;
  /** What level 2 adds to it, and then level 3. */
  readonly better: readonly [ItemKind, ItemKind];
  /** The next shot: what it is, where it lies ready to fly, its size there, and how many times bigger it is in the hand, to be seen from above. */
  readonly round: { readonly item: ItemKind; readonly at: Offset; readonly scale: number; readonly inHand: number };
  /** The right hand's grip, from the chest. Everything below is measured from there, along the weapon. */
  readonly at: Offset;
  readonly left: Offset;
  readonly muzzle: Offset;
  /** Where the left hand goes to load it, and where the next shot is kept, which is measured from the chest. */
  readonly work: Offset;
  readonly store: Offset;
  readonly scale: number;
  /** How far up it points, in radians. */
  readonly pitch: number;
  /** A shot throws it back this far, lifts it this far and turns its nose up this much. */
  readonly kick: Shift;
  /** How it is held while the left hand is off it, loading: so the work can be seen from above. */
  readonly load: Shift;
}

/** The left hip, from the chest: a pocket for tomatoes and seeds. */
const HIP: Offset = [0.26, -0.44, 0.06];

/** Every weapon held in two hands. */
export type HeldWeapon = CraftedWeapon;

/** The crafted weapons, which take two hands. The Seed Shooter is part of the farmer's own model. */
const GRIPS: Readonly<Record<HeldWeapon, Grip>> = {
  // The arms jump with the shot.
  crossbow: {
    item: "Crossbow",
    fixed: "CrossbowFrame",
    better: ["CrossbowII", "CrossbowIII"],
    round: { item: "CarrotBolt", at: [0, 0.23, 0.36], scale: 1, inHand: 2 },
    at: [-0.1, -0.12, 0.3],
    left: [0, -0.06, 0.4],
    muzzle: [0, 0.12, 0.95],
    work: [0, 0.12, 0],
    // Out of a quiver on the back: the hand comes up over the shoulder, and holds the carrot where it shows against the ground.
    store: [0.34, 0.62, 0.1],
    scale: 0.92,
    pitch: 0.04,
    kick: { back: 0.26, lift: 0.3, up: 0.8 },
    // Tipped down and pulled in, as a crossbow is spanned.
    load: { back: 0.14, lift: -0.08, up: -0.5 },
  },
  // Carried high against the chest, so the arms do not drag the farmer into a crouch as they run. A shot drives the tube down.
  mortar: {
    item: "Mortar",
    fixed: "Mortar",
    better: ["MortarII", "MortarIII"],
    round: { item: "TomatoShot", at: [0, 0.05, 0.6], scale: 0.95, inHand: 1 },
    at: [-0.15, -0.04, 0.26],
    left: [0.04, -0.06, 0.34],
    muzzle: [0, 0.04, 0.72],
    work: [0, 0.2, 0.84],
    store: HIP,
    scale: 1,
    pitch: 0.38,
    kick: { back: 0.3, lift: -0.24, up: 0.22 },
    // Mouth up, so the tomato can be dropped in.
    load: { back: 0.12, lift: -0.06, up: 0.75 },
  },
  // Held low at the hip, and thrown up over the head by each shot.
  blunderbuss: {
    item: "Blunderbuss",
    fixed: "BlunderbussStock",
    swings: "BlunderbussBarrel",
    better: ["BlunderbussII", "BlunderbussIII"],
    round: { item: "SeedLoad", at: [0, 0.02, 0.67], scale: 1, inHand: 1 },
    at: [-0.12, -0.2, 0.26],
    left: [0, -0.04, 0.3],
    muzzle: [0, 0.02, 0.74],
    work: [0, 0.16, 0.02],
    store: HIP,
    scale: 1,
    pitch: 0.06,
    kick: { back: 0.3, lift: 0.5, up: 1 },
    // Brought up to the chest, where the open breech is in reach.
    load: { back: 0.06, lift: 0.14, up: 0.12 },
  },
};
/** The crossbow's string, along the weapon: the tip of the bow it runs to on each side, how far ahead its middle is when flat and when drawn, and how far it hums. */
const STRING = { tip: [0.65, 0.085, 0.385], flat: 0.385, drawn: 0.09, hum: 0.06 } as const;
/** The blunderbuss breaks at its hinge and takes its seeds at the breech: how far the barrel hangs down, in radians, and how much it shakes as it snaps shut. Its stock fitting stays behind. */
const BREAK = { hinge: [0, -0.05, 0.12], breech: [0, 0.06, 0.05], angle: 0.85, shake: 0.14, stays: "FitSpringStock" } as const;
/** Each push of the tamping hand goes this far into the mortar's mouth and sinks the tube this far, in meters. */
const TAMP = { into: 0.1, sink: 0.1 } as const;
/** What is carried lies this far above the wrist, in meters. */
const PALM = 0.07;
/** A small one of whatever is about to be built, carried like a dish. Every make of turret is as small. */
const SMALL = 0.24;
export const CARRIED: Readonly<Record<Buildable, { readonly item: ItemKind; readonly scale: number }>> = {
  wall: { item: "WallWhole", scale: 0.4 },
  ...{ turret: { item: "Turret", scale: SMALL }, mortarTurret: { item: "MortarTurret", scale: SMALL } },
  ...{ boltThrower: { item: "BoltThrower", scale: SMALL }, crowRattle: { item: "CrowRattle", scale: SMALL } },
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

const ease = (t: number): number => t * t * (3 - 2 * t);

/** A big weapon in both hands. `locate` turns an offset from the chest into a place in the world. */
export function createHeld(locate: (offset: Offset, into: Vector3) => Vector3) {
  const grip = new Vector3();
  const turn = new Quaternion();
  /** The barrel of a gun that is broken open hangs down from the rest of it. */
  const bent = new Quaternion();
  const hinged = new Vector3();
  const euler = new Euler();
  const spot = new Vector3();
  const other = new Vector3();
  const carried = new Vector3();
  const size = new Vector3();
  const tilt = new Quaternion();
  const matrix = new Matrix4();
  const AXIS = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0) };
  let weapon: HeldWeapon = "crossbow";
  let level = 1;
  let pose: Pose = READY;

  const along = ([left, up, ahead]: Offset, into: Vector3): Vector3 =>
    into.set(left, up, ahead).multiplyScalar(GRIPS[weapon].scale).applyQuaternion(turn).add(grip);
  /** A place on the part that swings around the hinge, which is all of the weapon while it is shut. */
  const onBarrel = ([left, up, ahead]: Offset, into: Vector3): Vector3 =>
    into.set(left, up, ahead).multiplyScalar(GRIPS[weapon].scale).applyQuaternion(bent).add(hinged);
  /** Where the left hand works right now: on the string as it is drawn, in the mouth as it tamps, or over the open breech. */
  function workAt(into: Vector3): Vector3 {
    const [left, up, ahead] = GRIPS[weapon].work;
    if (weapon === "crossbow") return along([left, up, STRING.flat + (STRING.drawn - STRING.flat) * pose.shut], into);
    return along([left, up, ahead - (weapon === "mortar" ? pose.press * TAMP.into : 0)], into);
  }

  /** One half of the string, from a tip of the bow to wherever its middle is. */
  function drawString(items: Items, side: 1 | -1, grown: number): void {
    const [out, up, ahead] = STRING.tip;
    const nock = STRING.flat + (STRING.drawn - STRING.flat) * pose.shut + STRING.hum * pose.wobble;
    tilt.setFromAxisAngle(AXIS.y, Math.atan2(nock - ahead, side * out)).premultiply(turn);
    const scale = GRIPS.crossbow.scale * grown;
    items.draw("CrossbowString", matrix.compose(along([(side * out) / 2, up, (ahead + nock) / 2], spot), tilt, size.set(Math.hypot(out, ahead - nock) * scale, scale, scale)));
  }

  /** The next shot: in the hand that fetched it, on its way into the weapon, or lying ready. */
  function drawRound(items: Items, grown: number): void {
    const { round, scale } = GRIPS[weapon];
    const isBroken = weapon === "blunderbuss";
    // Seeds tipped into the breech are gone from sight, and show again in the mouth once it is shut.
    const full = scale * round.scale * grown;
    if (isBroken && pose.seated >= 1) items.draw(round.item, matrix.compose(onBarrel(round.at, spot), bent, size.setScalar(full * ease(pose.shut))));
    if (pose.round <= 0 || (isBroken && pose.seated >= 1)) return;
    const [left, up, ahead] = round.at;
    const seat = isBroken ? along(BREAK.breech, spot) : along([left, up, ahead - (weapon === "mortar" ? pose.press * TAMP.into * 0.5 : 0)], spot);
    other.copy(carried).lerp(seat, ease(pose.seated));
    items.draw(round.item, matrix.compose(other, turn, size.setScalar(full * pose.round * (isBroken ? 1 - pose.seated : round.inHand + (1 - round.inHand) * pose.seated))));
  }

  return {
    /** Puts the weapon where it belongs this frame, and the hands on it. `shown` is how far it is through its shot and reload. */
    aim(tool: HeldWeapon, levels: Partial<Record<HeldWeapon, number>>, yaw: number, hands: { readonly left: Vector3; readonly right: Vector3 }, shown: Pose): void {
      weapon = tool;
      level = levels[tool] ?? 1;
      pose = shown;
      const { at, left, pitch, kick, load, store } = GRIPS[weapon];
      const sunk = weapon === "mortar" ? pose.press * TAMP.sink : 0;
      // The right hand keeps it in its loading place for as long as the left is off it.
      const loading = pose.atWork + pose.atBelt;
      const shift = (part: keyof Shift): number => kick[part] * pose.thrown + load[part] * loading;
      turn.setFromEuler(euler.set(-pitch - shift("up"), yaw, 0, "YXZ"));
      locate([at[0], at[1] + shift("lift") - sunk, at[2] - shift("back")], grip);
      const open = weapon === "blunderbuss" ? (1 - pose.shut) * BREAK.angle + pose.wobble * BREAK.shake : 0;
      bent.setFromAxisAngle(AXIS.x, open).premultiply(turn);
      // Where the barrel's own origin ends up, so that the hinge stays where it is.
      along(BREAK.hinge, hinged).sub(spot.set(...BREAK.hinge).multiplyScalar(GRIPS[weapon].scale).applyQuaternion(bent));
      hands.right.copy(grip);
      // From its grip, part of the way to the work and part of the way to where the next shot is kept.
      const from = onBarrel(left, hands.left);
      workAt(spot).sub(from);
      locate(store, other).sub(from);
      from.addScaledVector(spot, pose.atWork).addScaledVector(other, pose.atBelt);
      carried.copy(from).setY(from.y + PALM);
    },
    muzzle: (into: Vector3): Vector3 => along(GRIPS[weapon].muzzle, into),
    /** `shown` can still be the weapon before this one, shrinking away. `fit` is what its blueprint adds. */
    draw(items: Items, shown: ItemKind, grown: number, fit: ItemKind | null = null): void {
      const { item, fixed, swings, better, scale } = GRIPS[weapon];
      matrix.compose(grip, turn, size.setScalar(scale * grown));
      if (shown !== item) {
        items.draw(shown, matrix);
        return;
      }
      items.draw(fixed, matrix);
      if (fit === BREAK.stays) items.draw(fit, matrix);
      if (weapon === "crossbow") for (const side of [1, -1] as const) drawString(items, side, grown);
      // Everything else rides on the barrel, which is the whole weapon unless it breaks open.
      matrix.compose(hinged, bent, size.setScalar(scale * grown));
      if (swings) items.draw(swings, matrix);
      for (const part of better.slice(0, Math.max(0, level - 1))) items.draw(part, matrix);
      if (fit && fit !== BREAK.stays) items.draw(fit, matrix);
      drawRound(items, grown);
    },
  };
}
