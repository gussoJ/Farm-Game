import { AnimationMixer, BufferAttribute, type BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, LoopOnce, Matrix4, type MeshToonMaterial, Quaternion, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { isUp } from "../../../shared/moles";
import type { Point } from "../../../shared/state";
import { type AnimatedModel, meshesIn, type Models, skinnedIn } from "../art/models";
import { EYE_INK, PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import type { Decals } from "./decals";
import { type MolePose, molePose } from "./molePose";
import type { MoleState } from "./phase2";
import { stunFlash } from "./stunned";

/** Bigger than the model's file has it, so it is found from the game's height. */
const SIZE = 1.35;
/** Meters it sinks to be out of sight. */
const DEPTH = 1.2;
/** The mound: its size as it travels, how flat and how wide it lies open around a mole that is up, and how quickly it changes, per second. */
const MOUND = { size: 1.2, tall: 1.45, openTall: 0.5, openWide: 1.12, rate: 9 } as const;
/** Two moles, and the heaps of those that just went. */
const MOUNDS = 8;
/** A mound rolls as it goes: how far, and radians for each meter. */
const ROLLING = { lean: 0.13, swell: 0.12, perMeter: 5.5 } as const;
/** Crumbs fly for every so many meters dug, and a line of loose soil stays behind it for some seconds. */
const TRAIL = { every: 0.32, length: 0.46, width: 0.34, strength: 0.5, life: 9, color: new Color(PALETTE.mud).lerp(new Color(PALETTE.soil), 0.25) } as const;
/** The moon on fresh soil, so a mound stands out from dark ground and from a plot's own soil: brightest at its edge. */
const RIM = new Color(PALETTE.gold).lerp(new Color(PALETTE.cream), 0.5);
const RIM_LIGHT = { mound: 0.62, mole: 0.5 } as const;
/** Open eyes shine this strongly while it blinks. */
const EYE_LIGHT = 0.75;
const POSE_RATE = 24;
/** It turns this quickly, per second, and whips round to bite. */
const TURN_RATE = { usual: 12, bite: 34 } as const;
/** Its face stays within this many radians of the camera's side while it blinks, or nobody would see it blink. */
const FACING = 0.6;
const FLASH = { seconds: 0.12, strength: 0.8 } as const;
const JOLT = { meters: 0.16, rate: 10 } as const;
const SHIVER = 0.05;
const TIPPED = { roll: 1.25, lift: 0.3 } as const;
const STUN_GLOW = { color: new Color(PALETTE.cream), strength: 0.4 } as const;
/** Knocked out of its hole it flies in an arc: seconds, and meters high. */
const HOP = { seconds: 0.34, height: 0.7 } as const;
/** A death: seconds, and for one that was kicked how fast it flies up, spins and falls. */
const DEATH = { seconds: 0.8, toss: 4.2, spin: 11, gravity: 13 } as const;
/** Further than this from its old hole it digs a new one, in meters. */
const NEW_HOLE = 0.4;

const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const ease = (rate: number, seconds: number): number => 1 - Math.exp(-rate * seconds);

/** Marks the points painted as eyes, white and pupil, so the shader can shut and light them. */
function withEyes(geometry: BufferGeometry): void {
  const color = geometry.getAttribute("color");
  const tints = [new Color(PALETTE.cream), new Color(EYE_INK)];
  const isEye = (index: number) => tints.some(({ r, g, b }) => Math.abs(color.getX(index) - r) + Math.abs(color.getY(index) - g) + Math.abs(color.getZ(index) - b) < 0.03);
  geometry.setAttribute("eye", new BufferAttribute(Float32Array.from({ length: color.count }, (_, index) => Number(isEye(index))), 1));
}

/** A pale edge of light on what this material is on. */
const rimmed = (light: number): string => `totalEmissiveRadiance += rim * ${light.toFixed(2)} * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);`;

function furry(uniforms: { readonly shut: { value: number }; readonly glow: { value: number } }): MeshToonMaterial {
  const material = toonMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { rim: { value: RIM }, lid: { value: new Color(PALETTE.mud) } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float eye;\nvarying float vEye;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvEye = eye;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float shut;\nuniform float glow;\nuniform vec3 rim;\nuniform vec3 lid;\nvarying float vEye;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, lid, vEye * shut);")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vEye * (1.0 - shut) * glow * ${EYE_LIGHT.toFixed(2)};\n${rimmed(RIM_LIGHT.mole)}`);
  };
  return material;
}

function earthen(): MeshToonMaterial {
  const material = toonMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { rim: { value: RIM } });
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 rim;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${rimmed(RIM_LIGHT.mound)}`);
  };
  return material;
}

/** Which way it turns: toward its target, but with its face to be seen while it sits there blinking. Zero is toward the camera. */
export function facingOf(act: MoleState["act"], angle: number): number {
  const yaw = wrap(Math.PI / 2 - angle);
  return act === "blink" || act === "rise" ? Math.max(-FACING, Math.min(FACING, yaw)) : yaw;
}

function createMole(model: AnimatedModel, first: MoleState) {
  const root = clone(model.root);
  const uniforms = { shut: { value: 0 }, glow: { value: 0 } };
  const material = furry(uniforms);
  const plain = toonMaterial();
  for (const mesh of meshesIn(root)) {
    mesh.material = mesh instanceof SkinnedMesh ? material : plain;
    // Its teeth and claws lie within the body's shadow, and every shadow is one more draw.
    mesh.castShadow = mesh instanceof SkinnedMesh;
    mesh.frustumCulled = false;
  }
  const holder = new Group();
  holder.rotation.order = "YXZ";
  holder.add(root);
  const mixer = new AnimationMixer(root);
  const action = (name: string) => {
    const clip = model.clips.find((each) => each.name === name);
    if (!clip) throw new Error(`The mole has no animation called ${name}`);
    return mixer.clipAction(clip);
  };
  action("Idle").play();
  const flinch = action("HitRecieve").setLoop(LoopOnce, 1);

  const at = { x: first.x, z: first.z };
  /** Its hole, or its mound while it is under. */
  const hole = { x: first.x, z: first.z, size: 0, open: isUp({ act: first.act === "staggered" ? "hurt" : first.act }) ? 1 : 0, dug: 0 };
  let { act, since } = first;
  let yaw = facingOf(act, first.angle);
  const pose: { -readonly [Key in keyof MolePose]: number } = { ...molePose(act, since) };
  let flash = 0;
  let jolt = 0;
  let joltAngle = 0;
  let hop: number | null = null;
  let sinceCrumbs = 0;
  let dying: number | null = null;
  let leaving = false;
  let kicked: { height: number; speed: number; readonly to: Point | null } | null = null;

  function show(): void {
    const shake = pose.shiver * SHIVER;
    const shove = jolt * JOLT.meters;
    const arc = hop === null ? 0 : Math.sin(Math.PI * Math.min(1, hop / HOP.seconds)) * HOP.height;
    holder.visible = pose.up > 0.02;
    holder.position.set(
      at.x + Math.sin(yaw) * pose.reach + Math.cos(joltAngle) * shove + (Math.random() - 0.5) * shake,
      (pose.up - 1) * DEPTH + arc + pose.tip * TIPPED.lift + (kicked?.height ?? 0),
      at.z + Math.cos(yaw) * pose.reach + Math.sin(joltAngle) * shove + (Math.random() - 0.5) * shake,
    );
    holder.rotation.set(-pose.pitch, yaw, pose.wobble + pose.tip * TIPPED.roll);
    const gone = dying === null ? 1 : Math.min(1, dying / (DEATH.seconds * 0.4));
    holder.scale.set(SIZE * gone * (2 - pose.tall), SIZE * gone * pose.tall, SIZE * gone);
    [uniforms.shut.value, uniforms.glow.value] = [pose.shut, pose.glow];
    const lit = act === "staggered" && dying === null ? stunFlash(since) * STUN_GLOW.strength : 0;
    material.emissive.copy(STUN_GLOW.color).multiplyScalar(lit).addScalar((flash / FLASH.seconds) * FLASH.strength);
  }

  /** Follows the rules' place, and keeps the hole where it was dug. */
  function follow(state: MoleState, seconds: number, dig: (at: Point) => void): void {
    const under = state.act === "tunnel" || state.act === "dive";
    if (state.act !== act) {
      if (state.act === "hurt" || state.act === "staggered") hop = 0;
      [act, since] = [state.act, state.since];
    } else since += seconds;
    if (hop === null) Object.assign(at, { x: state.x, z: state.z });
    else {
      const share = ease(14, seconds);
      at.x += (state.x - at.x) * share;
      at.z += (state.z - at.z) * share;
    }
    yaw += wrap(facingOf(state.act, state.angle) - yaw) * ease(state.act === "bite" ? TURN_RATE.bite : TURN_RATE.usual, seconds);
    if (!under) return;
    const meters = Math.hypot(at.x - hole.x, at.z - hole.z);
    if (meters > NEW_HOLE) hole.size = 0;
    Object.assign(hole, { x: at.x, z: at.z, dug: hole.dug + meters });
    sinceCrumbs += meters;
    if (sinceCrumbs < TRAIL.every) return;
    sinceCrumbs = 0;
    dig(at);
  }

  function fall(seconds: number): void {
    if (dying === null) return;
    dying = Math.max(0, dying - seconds);
    if (!kicked) return;
    if (kicked.to) {
      at.x += (kicked.to.x - at.x) * ease(9, seconds);
      at.z += (kicked.to.z - at.z) * ease(9, seconds);
    }
    kicked = { ...kicked, height: Math.max(0, kicked.height + kicked.speed * seconds), speed: kicked.speed - DEATH.gravity * seconds };
    yaw += DEATH.spin * seconds;
  }

  return {
    holder,
    hole,
    at: (): Point => at,
    isGone: (): boolean => hole.size < 0.02 && (leaving || dying === 0),
    hit(angle: number, strength: number): void {
      flash = FLASH.seconds;
      jolt = Math.max(jolt, strength);
      joltAngle = angle;
      if (strength > 0.5) flinch.reset().setEffectiveWeight(strength).play();
    },
    die(angle: number, finished: boolean, to: Point | null): void {
      dying = DEATH.seconds;
      [joltAngle, jolt] = [angle, 1];
      if (finished) kicked = { height: 0.2, speed: DEATH.toss, to };
      action("Idle").stop();
      flinch.stop();
      const death = action("Death").setLoop(LoopOnce, 1);
      death.clampWhenFinished = true;
      death.reset().play();
    },
    /** Morning, or its three bites are taken: back under the ground, and the heap slumps. */
    leave(): void {
      leaving = true;
      if (act !== "tunnel" && act !== "dive") [act, since] = ["dive", 0];
    },
    update(state: MoleState | null, seconds: number, dig: (at: Point) => void): void {
      flash = Math.max(0, flash - seconds);
      jolt = jolt < 0.01 ? 0 : jolt * Math.exp(-JOLT.rate * seconds);
      if (hop !== null) hop = hop + seconds >= HOP.seconds ? null : hop + seconds;
      if (state) follow(state, seconds, dig);
      else since += seconds;
      fall(seconds);
      const stays = state !== null;
      hole.size += (Number(stays) - hole.size) * ease(stays ? MOUND.rate : MOUND.rate * 0.35, seconds);
      hole.open += (Number(act !== "tunnel" && act !== "dive") - hole.open) * ease(MOUND.rate * 1.6, seconds);
      if (dying === null) {
        const wanted = molePose(act, since);
        const share = ease(POSE_RATE, seconds);
        // Coming up and going under are timed by the rules, and eyes shut at once.
        for (const key of Object.keys(pose) as (keyof MolePose)[]) pose[key] += (wanted[key] - pose[key]) * (key === "up" || key === "shut" ? 1 : share);
      }
      show();
      mixer.update(seconds);
    },
    dispose(): void {
      for (const mesh of skinnedIn(holder)) mesh.skeleton.dispose();
      material.dispose();
      plain.dispose();
    },
  };
}

type Mole = ReturnType<typeof createMole>;

/** Every mole on the farm: a mound while it is under, and itself in the open hole while it is up. `crumbs` flies where one digs. */
export function createMoles(models: Models, soil: Decals, crumbs: (at: Point) => void) {
  const { mole: model } = models;
  for (const { geometry } of skinnedIn(model.root)) withEyes(geometry);
  const mounds = new InstancedMesh(models.prop("Mound"), earthen(), MOUNDS);
  mounds.instanceMatrix.setUsage(DynamicDrawUsage);
  mounds.castShadow = true;
  mounds.receiveShadow = true;
  mounds.frustumCulled = false;
  mounds.count = 0;
  const group = new Group();
  // Never shown. It keeps the shaders on the graphics card, as in slugs.ts, so the first mole of a night does not stutter.
  const understudy = createMole(model, { id: -1, x: 0, z: 0, angle: 0, act: "tunnel", since: 0, goal: null, hp: 1, maxHp: 1, poise: 0, maxPoise: 1 });
  understudy.holder.visible = false;
  group.add(understudy.holder, mounds);
  const alive = new Map<number, Mole>();
  const going = new Set<Mole>();
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const axis = new Vector3();
  const spot = new Vector3();
  const size = new Vector3();

  function dig(at: Point): void {
    crumbs(at);
    soil.add({ x: at.x, z: at.z, angle: Math.random() * Math.PI, length: TRAIL.length, width: TRAIL.width, color: TRAIL.color, strength: TRAIL.strength, life: TRAIL.life });
  }

  function heap({ hole }: Mole): void {
    if (mounds.count >= MOUNDS || hole.size < 0.02) return;
    const rolling = Math.sin(hole.dug * ROLLING.perMeter) * (1 - hole.open);
    const wide = MOUND.size * hole.size * (1 + (MOUND.openWide - 1) * hole.open);
    const tall = MOUND.size * hole.size * (MOUND.tall + (MOUND.openTall - MOUND.tall) * hole.open) * (1 + rolling * ROLLING.swell);
    turn.setFromAxisAngle(axis.set(1, 0, 0.4).normalize(), rolling * ROLLING.lean);
    mounds.setMatrixAt(mounds.count, matrix.compose(spot.set(hole.x, 0.02, hole.z), turn, size.set(wide, tall, wide)));
    mounds.count += 1;
    mounds.instanceMatrix.needsUpdate = true;
  }

  function retire(id: number): Mole | undefined {
    const mole = alive.get(id);
    if (!mole) return undefined;
    alive.delete(id);
    going.add(mole);
    return mole;
  }

  return {
    group,
    at: (id: number): Point | null => alive.get(id)?.at() ?? null,
    hit: (id: number, angle: number, strength: number) => alive.get(id)?.hit(angle, strength),
    /** Call before the next update, which no longer has this one. */
    kill: (id: number, angle: number, finished: boolean, to?: Point) => retire(id)?.die(angle, finished, to ?? null),
    update(states: readonly MoleState[], seconds: number): void {
      for (const id of alive.keys()) if (!states.some((state) => state.id === id)) retire(id)?.leave();
      mounds.count = 0;
      for (const state of states) {
        let mole = alive.get(state.id);
        if (!mole) {
          mole = createMole(model, state);
          alive.set(state.id, mole);
          group.add(mole.holder);
        }
        mole.update(state, seconds, dig);
        heap(mole);
      }
      for (const mole of going) {
        mole.update(null, seconds, dig);
        heap(mole);
        if (!mole.isGone()) continue;
        going.delete(mole);
        group.remove(mole.holder);
        mole.dispose();
      }
      mounds.visible = mounds.count > 0;
    },
  };
}
