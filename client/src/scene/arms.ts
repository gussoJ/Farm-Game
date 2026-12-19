import { type Object3D, Quaternion, Vector3 } from "three";

/** Elbows point down, outward and a little back. On the ground there is no room below, so they stick out. */
const ELBOW = { out: 0.7, down: 1, back: 0.35 } as const;
const PRONE_ELBOW = { out: 1, down: -0.25, back: 0.5 } as const;

const shoulder = new Vector3();
const elbow = new Vector3();
const wrist = new Vector3();
const toward = new Vector3();
const bend = new Vector3();
const before = new Vector3();
const after = new Vector3();
const turn = new Quaternion();
const parent = new Quaternion();
const REST = new Quaternion();
const blend = (a: number, b: number, t: number): number => a + (b - a) * t;

function bone(root: Object3D, name: string): Object3D {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`The farmer has no bone called ${name}`);
  return found;
}

/** Turns a bone so that what points along `from` points along `to`, in the world. */
function swing(target: Object3D, from: Vector3, to: Vector3, weight: number): void {
  turn.setFromUnitVectors(from.normalize(), to.normalize());
  // slerp changes the first quaternion, so it starts from a copy of no turn at all.
  turn.slerp(REST, 1 - weight);
  target.parent?.getWorldQuaternion(parent);
  target.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert());
  target.updateMatrixWorld(true);
}

/** One arm that can reach for a point, on top of whatever the animation is doing. */
export function createArm(root: Object3D, side: "L" | "R") {
  const [upper, lower, hand] = ["UpperArm", "LowerArm", "Wrist"].map((name) => bone(root, name + side)) as [Object3D, Object3D, Object3D];
  const animated = { upper: upper.quaternion.clone(), lower: lower.quaternion.clone() };
  const outward = side === "L" ? 1 : -1;

  return {
    /** Where the hand is right now. */
    wrist: (into: Vector3): Vector3 => hand.getWorldPosition(into),
    /** Puts back the animation's own pose. Needed before the next step, because the mixer only writes what changed. */
    release(): void {
      upper.quaternion.copy(animated.upper);
      lower.quaternion.copy(animated.lower);
    },
    /** Moves the wrist to `target`, or as close as the arm allows. `yaw` is the way the body faces, `prone` how far it lies on the ground, from 0 to 1. */
    reach(target: Vector3, yaw: number, weight: number, prone = 0): void {
      const pole = { out: blend(ELBOW.out, PRONE_ELBOW.out, prone), down: blend(ELBOW.down, PRONE_ELBOW.down, prone), back: blend(ELBOW.back, PRONE_ELBOW.back, prone) };
      animated.upper.copy(upper.quaternion);
      animated.lower.copy(lower.quaternion);
      if (weight < 0.001) return;
      upper.getWorldPosition(shoulder);
      lower.getWorldPosition(elbow);
      hand.getWorldPosition(wrist);
      const top = shoulder.distanceTo(elbow);
      const bottom = elbow.distanceTo(wrist);
      toward.subVectors(target, shoulder);
      const gap = Math.min(Math.max(toward.length(), Math.abs(top - bottom) + 0.01), (top + bottom) * 0.995);
      toward.normalize();
      bend.set(
        Math.cos(yaw) * pole.out * outward - Math.sin(yaw) * pole.back,
        -pole.down,
        -Math.sin(yaw) * pole.out * outward - Math.cos(yaw) * pole.back,
      );
      bend.addScaledVector(toward, -bend.dot(toward)).normalize();
      const along = (top * top + gap * gap - bottom * bottom) / (2 * gap);
      const aside = Math.sqrt(Math.max(0, top * top - along * along));
      swing(upper, before.subVectors(elbow, shoulder), after.copy(toward).multiplyScalar(along).addScaledVector(bend, aside), weight);
      lower.getWorldPosition(elbow);
      hand.getWorldPosition(wrist);
      swing(lower, before.subVectors(wrist, elbow), after.copy(toward).multiplyScalar(gap).add(shoulder).sub(elbow), weight);
    },
  };
}
