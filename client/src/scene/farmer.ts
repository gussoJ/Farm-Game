import { type AnimationAction, AnimationClip, AnimationMixer, type BufferGeometry, Euler, LoopOnce, type MeshToonMaterial, type Object3D, Quaternion, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Slot } from "../../../shared/state";
import { type AnimatedModel, materialName, merge, skinnedIn } from "../art/models";
import { farmerColor } from "../art/palette";
import { paint, toonMaterial } from "../art/toon";
import { createHands, type HandsState } from "./hands";

/** Speed at which the run cycles' feet stand still on the ground. Measured by tools/models/convert.mjs. */
const STRIDE_SPEED = 3.15;
const FADE_SECONDS = 0.18;
const TURN_RATE = 14;
/** Moving slower than this counts as standing, in meters per second. */
const STILL_SPEED = 0.4;
/** Further than this in one frame is a correction, not a step, in meters. */
const JUMP = 1.2;
/** A slightly bigger head and hat read better from above. */
const HEAD_SCALE = 1.28;
/** The whole farmer, a touch larger than life for the same reason. */
const BODY_SCALE = 1.18;
const SHOOTER_SCALE = 1.7;
/** Where the weapon ends while aiming: ahead, up and to the right, in meters. */
const MUZZLE = { ahead: 1.15, up: 1.68, right: 0.18 } as const;
/** How far each shot throws the weapon arm back, and for how long. */
const RECOIL = new Quaternion().setFromEuler(new Euler(-0.3, 0, 0.08));
const RECOIL_SECONDS = 0.16;
/** How long a bitten farmer flashes, how much a blow squashes them, and how quickly they spring back. */
const FLASH_SECONDS = 0.16;
const SQUASH = 0.14;
const SQUASH_RATE = 8;

/** Bones that walk. Everything else can aim or work at the same time. */
const LOWER_BODY = /^(Root|Body|Hips|UpperLeg|LowerLeg|Foot|PT)/;

type Layer = "lower" | "upper";

export interface FarmerState extends HandsState {
  readonly x: number;
  readonly z: number;
  /** Aim direction in radians, as in the game rules. */
  readonly angle: number;
}

function half(clip: AnimationClip, layer: Layer): AnimationClip {
  const tracks = clip.tracks.filter((track) => LOWER_BODY.test(track.name) === (layer === "lower"));
  return new AnimationClip(`${clip.name}:${layer}`, clip.duration, tracks);
}

/** Joins a character's dozen pieces into one painted mesh on the same skeleton. */
function assemble(root: Object3D, slot: Slot, wanted: (material: string) => boolean): SkinnedMesh<BufferGeometry, MeshToonMaterial> {
  const parts = skinnedIn(root).filter((mesh) => wanted(materialName(mesh)));
  const [first] = parts;
  if (!first) throw new Error("The farmer model has no parts");
  const geometry = merge(parts.map((mesh) => paint(mesh.geometry.clone(), farmerColor(materialName(mesh), slot))));
  const mesh = new SkinnedMesh(geometry, toonMaterial());
  first.parent?.add(mesh);
  mesh.bind(first.skeleton, first.bindMatrix);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // The limits used to skip off-screen objects ignore the animation, so they would be wrong.
  mesh.frustumCulled = false;
  return mesh;
}

const kicked = new Quaternion();
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createFarmer(model: AnimatedModel, slot: Slot) {
  const root = clone(model.root);
  const isShooter = (material: string) => material.startsWith("Shooter_");
  const originals = skinnedIn(root);
  const body = assemble(root, slot, (material) => !isShooter(material));
  const shooter = assemble(root, slot, isShooter);
  for (const mesh of originals) mesh.removeFromParent();
  // Grows around the grip, so it stays in the hand.
  shooter.geometry.computeBoundingBox();
  const grip = shooter.geometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3();
  shooter.geometry.translate(-grip.x, -grip.y, -grip.z).scale(SHOOTER_SCALE, SHOOTER_SCALE, SHOOTER_SCALE).translate(grip.x, grip.y, grip.z);
  root.getObjectByName("Head")?.scale.setScalar(HEAD_SCALE);
  const arm = root.getObjectByName("LowerArmR");
  if (!arm) throw new Error("The farmer has no right arm");
  /** Where the animation has the arm, without the recoil. */
  const restingArm = arm.quaternion.clone();
  root.scale.setScalar(BODY_SCALE);

  const mixer = new AnimationMixer(root);
  const action = (name: string, layer: Layer): AnimationAction => {
    const clip = model.clips.find((each) => each.name === name);
    if (!clip) throw new Error(`The farmer has no animation called ${name}`);
    return mixer.clipAction(half(clip, layer));
  };
  const loops = ["Idle", "Run", "Run_Back", "Run_Left", "Run_Right", "Idle_Gun_Pointing", "Death"];
  const actions: Record<Layer, Map<string, AnimationAction>> = {
    lower: new Map(loops.map((name) => [name, action(name, "lower")])),
    upper: new Map(loops.map((name) => [name, action(name, "upper")])),
  };
  for (const layer of ["lower", "upper"] as const) {
    const fall = actions[layer].get("Death");
    fall?.setLoop(LoopOnce, 1);
    if (fall) fall.clampWhenFinished = true;
  }
  const gestures = new Map(["Interact", "Gun_Shoot"].map((name) => [name, action(name, "upper").setLoop(LoopOnce, 1)]));
  const playing: Record<Layer, string> = { lower: "", upper: "" };

  function play(layer: Layer, name: string): void {
    if (playing[layer] === name) return;
    const next = actions[layer].get(name);
    const previous = actions[layer].get(playing[layer]);
    playing[layer] = name;
    if (!next) return;
    next.reset().setEffectiveWeight(1).play();
    // Both halves of a run must swing together.
    const partner = layer === "upper" && playing.lower === name ? actions.lower.get(name) : undefined;
    if (partner) next.time = partner.time;
    if (previous) next.crossFadeFrom(previous, FADE_SECONDS, false);
  }

  const hands = createHands(root);
  let facing = Math.PI / 2;
  let last: { x: number; z: number } | null = null;
  let speed = 0;
  let heading = facing;
  let recoil = 0;
  let flash = 0;
  /** 1 just after a blow, below 0 while springing up, fading to 0. */
  let squash = 0;

  /** Moves the body on top of the animation, which only rewrites what changed and so must get its own pose back first. */
  function animate(seconds: number): void {
    arm?.quaternion.copy(restingArm);
    mixer.update(seconds);
    if (arm) restingArm.copy(arm.quaternion);
    recoil = Math.max(0, recoil - seconds / RECOIL_SECONDS);
    if (recoil > 0) arm?.quaternion.slerp(kicked.copy(restingArm).multiply(RECOIL), recoil * recoil);
    flash = Math.max(0, flash - seconds / FLASH_SECONDS);
    body.material.emissive.setScalar(flash * 0.7);
    squash *= Math.exp(-SQUASH_RATE * seconds);
    const wide = BODY_SCALE * (1 + squash * SQUASH * 0.6);
    root.scale.set(wide, BODY_SCALE * (1 - squash * SQUASH), wide);
  }

  return {
    root,
    hands,
    /** Throws the weapon back. */
    kick(): void {
      recoil = 1;
    },
    /** Flashes and flinches. */
    hurt(): void {
      flash = 1;
      squash = 1;
    },
    /** Springs up, glad to be back. */
    cheer(): void {
      squash = -1.6;
    },
    /** Puts the end of the weapon into `target`, and returns where it points. */
    muzzle(target: Vector3): number {
      const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
      const { x, z } = root.position;
      target.set(x + cos * MUZZLE.ahead - sin * MUZZLE.right, MUZZLE.up, z + sin * MUZZLE.ahead + cos * MUZZLE.right);
      return facing;
    },
    /** A short upper-body movement on top of whatever the legs are doing. */
    gesture(name: "Interact" | "Gun_Shoot"): void {
      gestures.get(name)?.reset().setEffectiveWeight(3).setEffectiveTimeScale(name === "Interact" ? 2 : 1.6).fadeIn(0.06).play();
    },
    /** `source` is where food that appears in the hands came from. */
    update(state: FarmerState, source: (cooked: boolean) => Vector3, seconds: number): void {
      const { x, z, angle, tool, downed } = state;
      const dx = last ? x - last.x : 0;
      const dz = last ? z - last.z : 0;
      const gap = Math.hypot(dx, dz);
      if (seconds > 0 && gap < JUMP) {
        // Smoothed, so one uneven frame does not flip the animation.
        speed += (gap / seconds - speed) * Math.min(1, seconds * 20);
        if (gap > 0.001) heading = Math.atan2(dz, dx);
      }
      last = { x, z };
      const moving = speed > STILL_SPEED;
      const aiming = tool === "shooter" && !downed && !state.carrying && !state.chopping;
      const wanted = moving && !aiming ? heading : angle;
      if (!downed) facing += wrap(wanted - facing) * (1 - Math.exp(-TURN_RATE * seconds));

      root.position.set(x, 0, z);
      // The model looks along +z. The rules measure angles from +x.
      root.rotation.y = Math.PI / 2 - facing;
      shooter.visible = aiming;

      let legs = moving ? "Run" : "Idle";
      if (moving && aiming) {
        const across = wrap(heading - facing);
        if (Math.abs(across) > Math.PI * 0.75) legs = "Run_Back";
        else if (Math.abs(across) > Math.PI * 0.25) legs = across > 0 ? "Run_Right" : "Run_Left";
      }
      if (downed) legs = "Death";
      play("lower", legs);
      play("upper", aiming ? "Idle_Gun_Pointing" : legs);
      const pace = moving && !downed ? speed / (STRIDE_SPEED * BODY_SCALE) : 1;
      for (const layer of ["lower", "upper"] as const) {
        const current = actions[layer].get(playing[layer]);
        if (current && playing[layer] !== "Death") current.timeScale = playing[layer].startsWith("Run") ? pace : 1;
      }
      hands.release();
      animate(seconds);
      hands.update(state, source, seconds);
    },
    reset(): void {
      hands.reset();
      last = null;
      speed = 0;
    },
    dispose(): void {
      body.geometry.dispose();
      shooter.geometry.dispose();
    },
  };
}

export type Farmer = ReturnType<typeof createFarmer>;
