import { type AnimationAction, AnimationClip, AnimationMixer, BufferAttribute, type BufferGeometry, Euler, LoopOnce, Matrix4, type Object3D, Quaternion, Vector3 } from "three";
import { shapeOf } from "../../../shared/skills";
import { distance, type Farm, type GearId, type Point, type Tool, type Worn } from "../../../shared/state";
import { BARN, KITCHEN, ROLL, TICK_HZ } from "../../../shared/tuning";
import { isWeapon } from "../../../shared/weapons";
import type { FarmerModel } from "../art/farmerParts";
import { type Gait, gaitFor, legTurn, wrap } from "./gait";
import { createGestures } from "./gestures";
import { createGrowth, type Shape } from "./growth";
import { createHands, type HandsState } from "./hands";
import { type HeldWeapon, isCrafted } from "./held";
import type { ItemKind, Items } from "./items";
import { createOverlay } from "./overlay";
import { blowOf, createReload, type Kit, type Pose, READY, waitOf } from "./reload";
import { createSwing, RESTING, type SwingPose } from "./swing";
import { createTrail, createTumble } from "./tumble";

/** Speed at which the feet of each run stand still on the ground, in meters per second at the model's own size. Measured on the soles, from heel to toe. */
const STRIDE_SPEED: Readonly<Record<Gait, number>> = { Run: 3, Run_Back: 2.5 };
/** How quickly the legs turn under the body, per second. */
const LEG_TURN_RATE = 14;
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
/** How far each shot snaps the weapon arm back. */
const RECOIL = new Quaternion().setFromEuler(new Euler(-0.3, 0, 0.08));
/** The Seed Shooter's slide: the part of the gun above this height in the model, and how far back it runs, both in meters at the model's own size. */
const SLIDE = { above: 0.148, back: 0.1 } as const;
/** How far the body leans into its weapon while loading it, in radians. */
const HEAVE = 0.4;
/** What a swing does to the body: how far it leans in and how far it twists after the toy, in radians, and how far it sinks. */
const SWUNG = { lean: 0.32, twist: 0.42, sink: 0.35 } as const;
/** How long a bitten farmer flashes, how much a blow squashes them, and how quickly they spring back. */
const FLASH_SECONDS = 0.16;
const SQUASH = 0.14;
const SQUASH_RATE = 8;
/** A roll turns into its direction at once, and a crawl slowly. Both per second. */
const ROLL_TURN_RATE = 45;
const CRAWL_TURN_RATE = 4;
/** A sprint leans the body forward, in radians, and kicks up a puff every so many meters. */
const SPRINT = { lean: 0.28, rate: 8, dustMeters: 1.1 } as const;
/** The share of a roll, from its start, during which nothing can hurt the farmer. Ticks 1 to 6 of 10 in the rules. */
const SAFE_SHARE = (ROLL.safe.to + 1) / ROLL.ticks;
/** A blow throws the upper body back, in radians, and it comes forward again at this rate, per second. */
const STAGGER = { lean: 0.45, rate: 6 } as const;
/** A spring stock's throw rocks the body back on its heels, in radians, at this rate, per second. */
const THROWN = { lean: 0.55, rate: 14 } as const;
/** Seconds to blend into a roll, and out of it again. */
const ROLL_FADE = { in: 0.09, out: 0.18 } as const;
/** The moment of the Roll clip at which the farmer rests on one knee, in seconds. */
const KNEEL = 1.17;
/** How far someone bends over the board, or over their partner, in radians, and how quickly, per second. */
const BEND = { chop: 0.5, help: 0.62, rate: 10 } as const;
/** The trigger pulls at once. Picking something up is calmer. */
/** The finishing boot: played this much faster than recorded, weighted over everything else, and held for the blow's 0.4 s. */
const BOOT = { pace: 1.9, weight: 8, seconds: 0.4, fade: 0.12, stretch: -1.2 } as const;
const GESTURES = { Interact: { pace: 2, rise: 0.16, fall: 0.22 }, Gun_Shoot: { pace: 1.6, rise: 0.07, fall: 0.2 } } as const;
/**
 * A downed farmer lies face down: how far they lean over in radians, how far the middle of the body is from the feet,
 * how far it lies above the ground in meters, how far the head is bent back to look ahead, and how quickly they drop.
 */
const PRONE = { lean: 1.46, middle: 0.95, lift: 0.23, look: new Quaternion().setFromEuler(new Euler(-0.95, 0, 0)), rate: 7 } as const;
/** Meters one pull of both arms covers, and the speed of the legs at that pace, as a share of a run. */
const STROKE_METERS = 0.75;
const CRAWL_LEGS = 0.62;

/** Bones that walk. Everything else can aim or work at the same time. */
const LOWER_BODY = /^(Root|Body|Hips|UpperLeg|LowerLeg|Foot|PT)/;

type Layer = "lower" | "upper";

export interface FarmerState extends Omit<HandsState, "stroke" | "facing" | "shape"> {
  readonly x: number;
  readonly z: number;
  /** Aim direction in radians, as in the game rules. */
  readonly angle: number;
  readonly rolling: boolean;
  /** Running flat out. Optional until the game passes it. */
  readonly sprinting?: boolean;
  /** Flung back by a spring stock: slides upright, rocked back on the heels. */
  readonly thrown?: boolean;
  /** Meters off the ground, over a wall in a dodge with Vault. Missing means none. */
  readonly lift?: number;
  /** This farmer's own tree and then the partner's: it shapes the body. Missing, the body stays as it last was. */
  readonly skills?: Farm["skills"];
}

function half(clip: AnimationClip, layer: Layer): AnimationClip {
  const tracks = clip.tracks.filter((track) => LOWER_BODY.test(track.name) === (layer === "lower"));
  return new AnimationClip(`${clip.name}:${layer}`, clip.duration, tracks);
}

/** The same gun with its slide all the way back, as a shape to blend toward. The barrel lies along x there, pointing away from the hand. */
function slideOf(gun: BufferGeometry): BufferAttribute {
  const position = gun.getAttribute("position");
  const moved = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) if (position.getZ(index) > SLIDE.above) moved[index * 3] = SLIDE.back * SHOOTER_SCALE;
  return new BufferAttribute(moved, 3);
}

/** What each piece of gear looks like on the farmer. */
const GEAR_ITEMS: Readonly<Record<GearId, ItemKind>> = {
  ...{ light: "BootLight", grippy: "BootGrippy", muddy: "BootMuddy" },
  ...{ medic: "BeltMedic", ammo: "BeltAmmo", chef: "BeltChef", builder: "BeltBuilder" },
};
/** Boots sit a little below the ankle bones, and the belt below where the legs begin, which is where both bodies are widest. In meters. */
const WORN = { boots: -0.06, belt: -0.1 } as const;

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const side = new Vector3();
const toward = (from: Point, to: Point) => Math.atan2(to.z - from.z, to.x - from.x);

/** What the feet kick up: dust where a roll begins and ends, small puffs while sprinting, and a bright trail while a roll is safe. */
export type KickedUp = "scuff" | "dust" | "trail";

/** `model` is this farmer's own, from `models.farmerOf`. Another look needs another farmer. */
export function createFarmer(model: FarmerModel, scuff: (at: Point & { readonly lift?: number }, kind: KickedUp) => void) {
  const { root, body, shooter } = model;
  // Grows around the grip, so it stays in the hand.
  shooter.geometry.computeBoundingBox();
  const grip = shooter.geometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3();
  const slide = slideOf(shooter.geometry);
  shooter.geometry.translate(-grip.x, -grip.y, -grip.z).scale(SHOOTER_SCALE, SHOOTER_SCALE, SHOOTER_SCALE).translate(grip.x, grip.y, grip.z);
  shooter.geometry.morphAttributes.position = [slide];
  shooter.geometry.morphTargetsRelative = true;
  shooter.updateMorphTargets();
  /** Whatever is moved on top of the animation, parents first. */
  const bones = {
    ...{ legs: createOverlay(root, "Root"), waist: createOverlay(root, "Abdomen"), back: createOverlay(root, "Torso") },
    ...{ head: createOverlay(root, "Head"), arm: createOverlay(root, "LowerArmR") },
  };
  const moved = Object.values(bones);
  const [feet, thighs] = [model.hasLeftFoot ? ["FootL", "FootR"] : ["FootR"], ["UpperLegL", "UpperLegR"]].map((names) => names.flatMap((name) => root.getObjectByName(name) ?? [])) as [Object3D[], Object3D[]];
  const worn = { at: new Vector3(), bone: new Vector3(), turn: new Quaternion(), size: new Vector3(BODY_SCALE, BODY_SCALE, BODY_SCALE), matrix: new Matrix4() };
  bones.head.bone.scale.setScalar(HEAD_SCALE);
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
  const loops = ["Idle", "Run", "Run_Back", "Idle_Gun_Pointing", "Roll"];
  const poses = (layer: Layer) => new Map([...loops.map((name) => [name, action(name, layer)] as const), ["Kneel", action("Roll", layer, "kneel")] as const]);
  const actions: Record<Layer, Map<string, AnimationAction>> = { lower: poses("lower"), upper: poses("upper") };
  for (const name of ["Roll", "Kneel"]) {
    for (const each of [actions.lower.get(name), actions.upper.get(name)]) if (each) Object.assign(each.setLoop(LoopOnce, 1), { clampWhenFinished: true });
  }
  /** The legs of a run on top of lying still, so they move half as far. */
  const kicking = action("Run", "lower", "crawl").setEffectiveWeight(0).play();
  const kickClip = model.clips.find((each) => each.name === "Kick_Right");
  if (!kickClip) throw new Error("The farmer has no animation called Kick_Right");
  const boot = mixer.clipAction(kickClip).setLoop(LoopOnce, 1);
  let booting = 0;
  const gestures = createGestures(GESTURES, (name, index) => action(name, "upper", `${index}`).setLoop(LoopOnce, 1));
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
  const reload = createReload();
  const swing = createSwing();
  /** How far the Pink Wobbler is through its swing. */
  let swung: SwingPose = RESTING;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  /** How far the weapon in hand is through its shot and reload, how far that shot rocks the body, and what decides how long it takes. */
  let pose: Pose = READY;
  let rock = 0;
  let kit: Kit = { weapons: { crossbow: 0, mortar: 0, blunderbuss: 0 } };
  let facing = Math.PI / 2;
  let last: { x: number; z: number } | null = null;
  let speed = 0;
  let heading = facing;
  let gait: Gait = "Run";
  /** How far the legs are turned under the body, and how far the body bends over something, both in radians. */
  let legs = 0;
  let bend = 0;
  let sprint = 0;
  let stagger = 0;
  let dusted = 0;
  let flash = 0;
  /** 1 just after a blow, below 0 while springing up, fading to 0. */
  let squash = 0;
  const tumble = createTumble((ROLL.ticks / TICK_HZ));
  const isTrailDue = createTrail();
  let tool: Tool = "seeds";
  /** How far down on the ground, from 0 to 1, how much of a crawl, and where in its stroke. */
  let prone = 0;
  /** How far rocked back by a throw, from 0 to 1. */
  let reel = 0;
  let crawl = 0;
  let stroke = 0;
  const growth = createGrowth();
  let shape: Shape = { wide: 1, tall: 1 };
  const size = new Vector3(1, 1, 1);
  /** What turns a farmer of the usual size, and all they hold, into one of this shape: along the body's own axes, about the feet. */
  const stretch = new Matrix4();
  const stretched = new Matrix4();
  const place = new Matrix4();

  /** Stretches the farmer for the picture. Last of all, so that arms and hands never have to know. */
  function grow(): void {
    size.set(shape.wide, shape.tall, shape.wide);
    place.compose(root.position, root.quaternion, ONE);
    stretch.copy(place).scale(size).multiply(place.invert());
    root.scale.multiply(size);
    worn.size.copy(size).multiplyScalar(BODY_SCALE);
  }

  /** Moves the body on top of the animation, which only rewrites what changed and so must get its own pose back first. */
  function animate(seconds: number): void {
    for (const each of moved) each.release();
    gestures.update(seconds);
    if (booting > 0 && booting <= seconds) boot.fadeOut(BOOT.fade);
    booting = Math.max(0, booting - seconds);
    mixer.update(seconds);
    for (const each of moved) each.hold();
    // The legs turn toward where they run, and the back turns the rest of the body to where it aims.
    side.set(Math.sin(facing), 0, -Math.cos(facing));
    bones.legs.turn(UP, -legs);
    const lean = bend + sprint * SPRINT.lean - stagger * STAGGER.lean - reel * THROWN.lean - pose.thrown * rock + pose.bend * HEAVE + swung.force * SWUNG.lean;
    // Nothing at rest on the right, and all of it once the toy has gone over to the left.
    const twist = ((1 - swung.across) / 2) * SWUNG.twist;
    for (const half of [bones.waist, bones.back]) {
      half.turn(UP, legs / 2 + twist / 2);
      half.turn(side, lean / 2);
    }
    bones.head.add(PRONE.look, prone);
    const isShooter = tool === "shooter";
    bones.arm.add(RECOIL, isShooter ? pose.thrown : 0);
    if (shooter.morphTargetInfluences) shooter.morphTargetInfluences[0] = isShooter ? 1 - pose.shut : 0;
    flash = Math.max(0, flash - seconds / FLASH_SECONDS);
    body.material.emissive.setScalar(flash * 0.7);
    squash *= Math.exp(-SQUASH_RATE * seconds);
    const wide = BODY_SCALE * (1 + squash * SQUASH * 0.6);
    root.scale.set(wide, BODY_SCALE * (1 - squash * SQUASH), wide);
  }

  /** Leans into a sprint and leaves puffs behind it. */
  function kickDust(state: FarmerState, gap: number, seconds: number): void {
    const sprinting = state.sprinting === true && !state.downed && tumble.stage() === null;
    sprint += (Number(sprinting) - sprint) * (1 - Math.exp(-SPRINT.rate * seconds));
    dusted = sprinting && gap < JUMP ? dusted + gap : 0;
    if (dusted < SPRINT.dustMeters) return;
    dusted = 0;
    scuff(state, "dust");
  }

  /** Legs, arms and speed for this frame, once it is known which way the farmer faces. */
  function choose({ aiming, moving, kneeling }: { readonly aiming: boolean; readonly moving: boolean; readonly kneeling: boolean }, seconds: number): void {
    const stage = tumble.stage();
    const running = moving && prone < 0.5;
    const across = wrap(heading - facing);
    gait = gaitFor(across, running ? gait : "Run");
    legs += ((running && !stage ? legTurn(across, gait) : 0) - legs) * (1 - Math.exp(-LEG_TURN_RATE * seconds));
    const body = stage ? "Roll" : running ? gait : kneeling ? "Kneel" : "Idle";
    const fade = stage ? ROLL_FADE.in : playing.lower === "Roll" ? ROLL_FADE.out : FADE_SECONDS;
    play("lower", body, fade);
    // A gun is pointed with both arms. The toy takes one, and the other swings with the walk.
    play("upper", aiming && !stage && tool !== "wobbler" ? "Idle_Gun_Pointing" : body, fade);
    const pace = speed / (STRIDE_SPEED[gait] * BODY_SCALE * shape.wide);
    const frozen = stage?.clipTime ?? (body === "Kneel" ? KNEEL : null);
    for (const layer of ["lower", "upper"] as const) {
      const current = actions[layer].get(playing[layer]);
      if (!current) continue;
      current.timeScale = frozen !== null ? 0 : playing[layer].startsWith("Run") ? pace : 1;
      if (frozen !== null) current.time = frozen;
    }
    crawl += (Number(moving && prone > 0.5) - crawl) * (1 - Math.exp(-8 * seconds));
    kicking.setEffectiveWeight(crawl * prone);
    kicking.timeScale = CRAWL_LEGS;
  }

  const usual = {
    root,
    /** A shot just left: the weapon is thrown, and then loaded again for as long as it waits before the next. */
    kick(weapon: HeldWeapon | "shooter" | "wobbler"): void {
      const wait = waitOf(weapon, kit);
      if (weapon === "wobbler") {
        swing.start(wait);
        squash = Math.max(squash, SWUNG.sink);
        return;
      }
      reload.start(weapon, wait);
      const blow = blowOf(weapon, wait);
      ({ rock } = blow);
      squash = Math.max(squash, blow.sink);
    },
    /** Which side the swing under way came from: 1 for the right, -1 for the left. */
    swungFrom: swing.side,
    /** Smoke still coming out of the weapon in hand, from 0 to 1. */
    smoke: (): number => (root.visible ? pose.smoke : 0),
    /** Flashes and flinches, and drops whatever the hands were loading. */
    hurt(): void {
      reload.cut();
      flash = 1;
      squash = 1;
      stagger = 1;
    },
    /** A big boot, the finishing blow: the whole body swings into it for 0.4 s. */
    finish(): void {
      boot.reset().setEffectiveTimeScale(BOOT.pace).setEffectiveWeight(BOOT.weight).play();
      booting = BOOT.seconds;
      squash = BOOT.stretch;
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
      if (tool === "wobbler" && root.visible) {
        hands.tip(target);
        return facing;
      }
      const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
      const { x, z } = root.position;
      target.set(x + cos * MUZZLE.ahead - sin * MUZZLE.right, MUZZLE.up, z + sin * MUZZLE.ahead + cos * MUZZLE.right);
      return facing;
    },
    /** A short upper-body movement on top of whatever the legs are doing. */
    gesture: gestures.start,
    /** Boots on both feet and a belt round the middle, if any are worn. Call after `update`. */
    dress(items: Items, gear: Worn | undefined): void {
      if (!gear || !root.visible) return;
      root.getWorldQuaternion(worn.turn);
      /** In the middle of some bones. */
      const put = (item: ItemKind, bones: readonly Object3D[], drop: number) => {
        worn.at.set(0, 0, 0);
        for (const bone of bones) worn.at.addScaledVector(bone.getWorldPosition(worn.bone), 1 / bones.length);
        worn.at.y += drop;
        items.draw(item, worn.matrix.compose(worn.at, worn.turn, worn.size));
      };
      if (gear.boots) for (const foot of feet) put(GEAR_ITEMS[gear.boots], [foot], WORN.boots);
      if (gear.belt) put(GEAR_ITEMS[gear.belt], thighs, WORN.belt);
    },
    /** `source` is where food that appears in the hands came from. */
    update(state: FarmerState, source: (cooked: boolean) => Vector3, seconds: number): void {
      const { x, z, angle, downed, chopping, helping } = state;
      ({ tool } = state);
      kit = state;
      const dx = last ? x - last.x : 0;
      const dz = last ? z - last.z : 0;
      const gap = Math.hypot(dx, dz);
      const pace = seconds > 0 && gap < JUMP ? gap / seconds : 0;
      if (seconds > 0 && gap < JUMP) {
        // Smoothed, so one uneven frame does not flip the animation.
        speed += (pace - speed) * Math.min(1, seconds * 20);
        if (gap > 0.001) heading = Math.atan2(dz, dx);
      }
      // Whoever just came, or just changed clothes, already looks where they aim.
      if (!last) facing = heading = angle;
      last = { x, z };
      const moving = speed > STILL_SPEED;
      const { started, ended } = tumble.update(state.rolling && !downed, pace, seconds);
      if (started || ended) scuff(state, "scuff");
      const stage = tumble.stage();
      const rolling = stage !== null;
      if (isTrailDue(stage !== null && stage.share < SAFE_SHARE, seconds)) scuff(state, "trail");
      kickDust(state, gap, seconds);
      // Whoever works looks at their work.
      const work = chopping ? (distance(state, BARN.board) < distance(state, KITCHEN.board) ? BARN.board : KITCHEN.board) : helping;
      const aiming = isWeapon(tool) && !downed && !rolling && !state.carrying && !work;
      const wanted = work ? toward(state, work) : rolling || (moving && !aiming) ? heading : downed ? facing : angle;
      facing += wrap(wanted - facing) * (1 - Math.exp(-(rolling ? ROLL_TURN_RATE : downed ? CRAWL_TURN_RATE : TURN_RATE) * seconds));

      bend += ((chopping ? BEND.chop : helping ? BEND.help : 0) - bend) * (1 - Math.exp(-BEND.rate * seconds));
      stagger *= Math.exp(-STAGGER.rate * seconds);
      reel += (Number(state.thrown === true && !downed) - reel) * (1 - Math.exp(-THROWN.rate * seconds));
      prone += (Number(downed) - prone) * (1 - Math.exp(-PRONE.rate * seconds));
      if (moving && downed) stroke += (speed * seconds * Math.PI * 2) / STROKE_METERS;
      shape = growth.step(state.skills ? shapeOf(state.skills[0]) : null, seconds, calm.matches);
      const back = PRONE.middle * BODY_SCALE * shape.tall * prone;
      root.position.set(x - Math.cos(facing) * back, PRONE.lift * prone + (state.lift ?? 0), z - Math.sin(facing) * back);
      // The model looks along +z. The rules measure angles from +x.
      root.rotation.set(PRONE.lean * prone, Math.PI / 2 - facing, 0);
      shooter.visible = aiming && tool === "shooter";
      // A roll or a fall takes the hands off the weapon, and what they were doing ends there.
      if (!aiming) reload.cut();
      pose = reload.step(seconds, tool, calm.matches);
      if (!aiming || tool !== "wobbler") swing.cut();
      swung = swing.step(seconds);
      choose({ aiming, moving, kneeling: helping !== null }, seconds);
      hands.release();
      animate(seconds);
      // Both hands are on the ground in a roll.
      hands.update({ ...state, facing, stroke, swing: swung, tool: rolling ? "shooter" : tool, shape }, source, seconds, pose);
      grow();
    },
    reset(): void {
      hands.reset();
      growth.reset();
      reload.cut();
      last = null;
      speed = 0;
      prone = 0;
      legs = 0;
      bend = 0;
      sprint = 0;
      stagger = 0;
      reel = 0;
      tumble.reset();
    },
    dispose(): void {
      root.removeFromParent();
      body.skeleton.dispose();
      for (const mesh of [body, shooter]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };

  /** What is worked out at the usual size and seen from outside is stretched on its way out. */
  return {
    ...usual,
    muzzle(target: Vector3): number {
      const way = usual.muzzle(target);
      target.applyMatrix4(stretch);
      return way;
    },
    hands: {
      ...hands,
      at: (): Vector3 => hands.at().applyMatrix4(stretch),
      draw(items: Items): void {
        root.scale.divide(size);
        hands.draw({ ...items, draw: (kind, matrix, tint) => { items.draw(kind, stretched.multiplyMatrices(stretch, matrix), tint); } });
        root.scale.multiply(size);
      },
    },
  };
}

export type Farmer = ReturnType<typeof createFarmer>;
