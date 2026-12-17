import { type Object3D, Quaternion, Vector3 } from "three";

const axis = new Vector3();
const parent = new Quaternion();
const turn = new Quaternion();

/** A bone that can be moved on top of the animation, which only rewrites what changed and so must get its own pose back first. */
export function createOverlay(root: Object3D, name: string) {
  const bone = root.getObjectByName(name);
  if (!bone) throw new Error(`The farmer has no bone called ${name}`);
  const animated = bone.quaternion.clone();
  return {
    bone,
    /** Before the animation moves on. */
    release(): void {
      bone.quaternion.copy(animated);
    },
    /** Right after it has. */
    hold(): void {
      animated.copy(bone.quaternion);
    },
    /** Turns the bone around a direction in the world, whatever its parents do. Parents must be done first. */
    turn(around: Vector3, angle: number): void {
      if (Math.abs(angle) < 0.0005) return;
      bone.parent?.getWorldQuaternion(parent);
      bone.quaternion.premultiply(turn.setFromAxisAngle(axis.copy(around).applyQuaternion(parent.invert()), angle));
    },
    /** Blends toward the animation's own pose turned by `by`, in the bone's own directions. */
    add(by: Quaternion, weight: number): void {
      if (weight > 0) bone.quaternion.slerp(turn.copy(bone.quaternion).multiply(by), weight);
    },
  };
}
