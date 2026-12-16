import { type AnimationAction, AnimationClip, AnimationMixer, type BufferGeometry, Euler, LoopOnce, type MeshToonMaterial, type Object3D, Quaternion, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { CraftedWeapon, Point, Slot, Tool } from "../../../shared/state";
import { ROLL, TICK_HZ } from "../../../shared/tuning";
import { isWeapon } from "../../../shared/weapons";
import { type AnimatedModel, materialName, merge, skinnedIn } from "../art/models";
import { farmerColor } from "../art/palette";
import { paint, toonMaterial } from "../art/toon";
import { createHands, type HandsState } from "./hands";
import { isCrafted } from "./held";
import { createTumble } from "./tumble";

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
/** A roll turns into its direction at once, and a crawl slowly. Both per second. */
const ROLL_TURN_RATE = 45;
const CRAWL_TURN_RATE = 4;
/** Seconds to blend into a roll, and out of it again. */
const ROLL_FADE = { in: 0.04, out: 0.16 } as const;
/**
 * A downed farmer lies face down: how far they lean over in radians, how far the middle of the body is from the feet,
 * how far it lies above the ground in meters, how far the head is bent back to look ahead, and how quickly they drop.
 */
const PRONE = { lean: 1.46, middle: 0.95, lift: 0.17, look: new Quaternion().setFromEuler(new Euler(-0.95, 0, 0)), rate: 7 } as const;
/** Meters one pull of both arms covers, and the speed of the legs at that pace, as a share of a run. */
const STROKE_METERS = 0.75;
const CRAWL_LEGS = 0.62;

/** Bones that walk. Everything else can aim or work at the same time. */
const LOWER_BODY = /^(Root|Body|Hips|UpperLeg|LowerLeg|Foot|PT)/;

type Layer = "lower" | "upper";

export interface FarmerState extends Omit<HandsState, "stroke"> {
  readonly x: number;
  readonly z: number;
  /** Aim direction in radians, as in the game rules. */
  readonly angle: number;
  readonly rolling: boolean;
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

/** `scuff` is called where a roll begins and where it ends. */
export function createFarmer(model: AnimatedModel, slot: Slot, scuff: (at: Point) => void) {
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
  const head = root.getObjectByName("Head");
  const arm = root.getObjectByName("LowerArmR");
  if (!arm || !head) throw new Error("The farmer has no right arm or no head");
  head.scale.setScalar(HEAD_SCALE);
  /** Where the animation has the arm and the head, without the recoil and the look ahead while crawling. */
  const restingArm = arm.quaternion.clone();
  const restingHead = head.quaternion.clone();
  root.scale.setScalar(BODY_SCALE);
  root.rotation.order = "YXZ";

  const mixer = new AnimationMixer(root);
  const action = (name: string, layer: Layer, use = ""): AnimationAction => {
    const clip = model.clips.find((each) => each.name === name);
    if (!clip) throw new Error(`The farmer has no animation called ${name}`);
    // A clip plays once at a time, so a second use of it needs a copy.
    const part = half(clip, layer);
    part.name += use;
    return mixer.clipAction(part);
  };
  const loops = ["Idle", "Run", "Run_Back", "Run_Left", "Run_Right", "Idle_Gun_Pointing", "Roll"];
  const actions: Record<Layer, Map<string, AnimationAction>> = {
    lower: new Map(loops.map((name) => [name, action(name, "lower")])),
    upper: new Map(loops.map((name) => [name, action(name, "upper")])),
  };
  for (const { Roll: tucked } of [Object.fromEntries(actions.lower), Object.fromEntries(actions.upper)]) {
    tucked?.setLoop(LoopOnce, 1);
    if (tucked) tucked.clampWhenFinished = true;
  }
  /** The legs of a run on top of lying still, so they move half as far. */
  const kicking = action("Run", "lower", "crawl").setEffectiveWeight(0).play();
  const gestures = new Map(["Interact", "Gun_Shoot"].map((name) => [name, action(name, "upper").setLoop(LoopOnce, 1)]));
  const playing: Record<Layer, string> = { lower: "", upper: "" };

  function play(layer: Layer, name: string, fade = FADE_SECONDS): void {
    if (playing[layer] === name) return;
    const next = actions[layer].get(name);
    const previous = actions[layer].get(playing[layer]);
    playing[layer] = name;
    if (!next) return;
    next.reset().setEffectiveWeight(1).play();
    // Both halves of a run must swing together.
    const partner = layer === "upper" && playing.lower === name ? actions.lower.get(name) : undefined;
    if (partner) next.time = partner.time;
    if (previous) next.crossFadeFrom(previous, fade, false);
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
  const tumble = createTumble((ROLL.ticks / TICK_HZ));
  let tool: Tool = "seeds";
  /** How far down on the ground, from 0 to 1, how much of a crawl, and where in its stroke. */
  let prone = 0;
  let crawl = 0;
  let stroke = 0;

  /** Moves the body on top of the animation, which only rewrites what changed and so must get its own pose back first. */
  function animate(seconds: number): void {
    arm?.quaternion.copy(restingArm);
    head?.quaternion.copy(restingHead);
    mixer.update(seconds);
    if (arm) restingArm.copy(arm.quaternion);
    if (head) restingHead.copy(head.quaternion);
    if (prone > 0.01) head?.quaternion.slerp(kicked.copy(restingHead).multiply(PRONE.look), prone);
    recoil = Math.max(0, recoil - seconds / RECOIL_SECONDS);
    if (recoil > 0) arm?.quaternion.slerp(kicked.copy(restingArm).multiply(RECOIL), recoil * recoil);
    flash = Math.max(0, flash - seconds / FLASH_SECONDS);
    body.material.emissive.setScalar(flash * 0.7);
    squash *= Math.exp(-SQUASH_RATE * seconds);
    const wide = BODY_SCALE * (1 + squash * SQUASH * 0.6);
    root.scale.set(wide, BODY_SCALE * (1 - squash * SQUASH), wide);
  }

  /** Legs, arms and speed for this frame, once it is known which way the farmer faces. */
  function choose(aiming: boolean, moving: boolean, seconds: number): void {
    const stage = tumble.stage();
    let legs = moving && prone < 0.5 ? "Run" : "Idle";
    if (moving && aiming) {
      const across = wrap(heading - facing);
      if (Math.abs(across) > Math.PI * 0.75) legs = "Run_Back";
      else if (Math.abs(across) > Math.PI * 0.25) legs = across > 0 ? "Run_Right" : "Run_Left";
    }
    if (stage) legs = "Roll";
    const fade = stage ? ROLL_FADE.in : playing.lower === "Roll" ? ROLL_FADE.out : FADE_SECONDS;
    play("lower", legs, fade);
    play("upper", aiming && !stage ? "Idle_Gun_Pointing" : legs, fade);
    const pace = moving ? speed / (STRIDE_SPEED * BODY_SCALE) : 1;
    for (const layer of ["lower", "upper"] as const) {
      const current = actions[layer].get(playing[layer]);
      if (!current) continue;
      current.timeScale = stage ? 0 : playing[layer].startsWith("Run") ? pace : 1;
      if (stage) current.time = stage.clipTime;
    }
    crawl += (Number(moving && prone > 0.5) - crawl) * (1 - Math.exp(-8 * seconds));
    kicking.setEffectiveWeight(crawl * prone);
    kicking.timeScale = CRAWL_LEGS;
  }

  return {
    root,
    hands,
    /** Throws the weapon back. */
    kick(weapon: CraftedWeapon | "shooter"): void {
      if (weapon === "shooter") recoil = 1;
      else hands.kick();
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
      if (isCrafted(tool) && root.visible) {
        hands.muzzle(target);
        return facing;
      }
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
      const { x, z, angle, downed } = state;
      ({ tool } = state);
      const dx = last ? x - last.x : 0;
      const dz = last ? z - last.z : 0;
      const gap = Math.hypot(dx, dz);
      const pace = seconds > 0 && gap < JUMP ? gap / seconds : 0;
      if (seconds > 0 && gap < JUMP) {
        // Smoothed, so one uneven frame does not flip the animation.
        speed += (pace - speed) * Math.min(1, seconds * 20);
        if (gap > 0.001) heading = Math.atan2(dz, dx);
      }
      last = { x, z };
      const moving = speed > STILL_SPEED;
      const { started, ended } = tumble.update(state.rolling && !downed, pace, seconds);
      if (started || ended) scuff(state);
      const rolling = tumble.stage() !== null;
      const aiming = isWeapon(tool) && !downed && !rolling && !state.carrying && !state.chopping;
      const wanted = rolling || (moving && !aiming) ? heading : downed ? facing : angle;
      facing += wrap(wanted - facing) * (1 - Math.exp(-(rolling ? ROLL_TURN_RATE : downed ? CRAWL_TURN_RATE : TURN_RATE) * seconds));

      prone += (Number(downed) - prone) * (1 - Math.exp(-PRONE.rate * seconds));
      if (moving && downed) stroke += (speed * seconds * Math.PI * 2) / STROKE_METERS;
      const back = PRONE.middle * BODY_SCALE * prone;
      root.position.set(x - Math.cos(facing) * back, PRONE.lift * prone, z - Math.sin(facing) * back);
      // The model looks along +z. The rules measure angles from +x.
      root.rotation.set(PRONE.lean * prone, Math.PI / 2 - facing, 0);
      shooter.visible = aiming && tool === "shooter";
      choose(aiming, moving, seconds);
      hands.release();
      animate(seconds);
      // Both hands are on the ground in a roll.
      hands.update({ ...state, stroke, tool: rolling ? "shooter" : tool }, source, seconds);
    },
    reset(): void {
      hands.reset();
      last = null;
      speed = 0;
      prone = 0;
      tumble.reset();
    },
    dispose(): void {
      body.geometry.dispose();
      shooter.geometry.dispose();
    },
  };
}

export type Farmer = ReturnType<typeof createFarmer>;
