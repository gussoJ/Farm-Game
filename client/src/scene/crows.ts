import { AnimationMixer, type Bone, Color, Group, LoopOnce, type MeshToonMaterial, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Point } from "../../../shared/state";
import { CROW, FARM_HALF_SIZE } from "../../../shared/tuning";
import { type AnimatedModel, skinnedIn } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";

export interface CrowState extends Point {
  readonly id: number;
  /** Meters above the ground. */
  readonly height: number;
  readonly eating: boolean;
  readonly full: boolean;
  readonly scared: boolean;
  readonly slowed: boolean;
}

const SCALE = 1.2;
/** The model hangs this far above its own feet, in meters. */
const HANG = 0.42 * SCALE;
/** How quickly the picture follows height, speed and direction, per second. */
const FOLLOW = { height: 11, speed: 9, turn: 7 } as const;
/** How far it leans into a turn for each radian per second, at most, and how far its nose follows a climb. */
const LEAN = { perTurn: 0.3, most: 0.85, climb: 0.22 } as const;
/** Waiting in the air, it flies circles: how wide in meters, and how fast in radians per second. Narrow, so a shot at the bird still hits. */
const CIRCLE = { radius: 0.4, speed: 3.4, below: 1.2 } as const;
/** It swoops in from further out and higher up than where the rules start it, in meters and seconds. */
const ARRIVAL = { out: 7, up: 2.5, seconds: 1.3 } as const;
/** One first seen this far inside the fence was here before this player was, in meters. */
const ALREADY_HERE = FARM_HALF_SIZE - 2;
/** At its meal it sits this much lower, with its feet in the leaves, in meters. */
const SETTLED = 0.2;
const DEPARTURE = { seconds: 1.1, climb: 3.5 } as const;
const PECK = { rate: 9, dip: 0.75, hop: 0.07 } as const;
/** Folded wings, as a share of their size. */
const FOLDED = 0.52;
const FLASH = { seconds: 0.13, strength: 0.8 } as const;
const JOLT = { meters: 0.35, rate: 7 } as const;
const FALL = { gravity: 11, push: 2.2, hop: 2.6, spin: 5, seconds: 1.15, shrink: 0.35 } as const;

/** A pale edge, so a dark bird stands out from dark ground at night. */
const RIM = { color: new Color(PALETTE.blue).lerp(new Color(PALETTE.cream), 0.35), strength: 0.75 } as const;

function rimmed(material: MeshToonMaterial): MeshToonMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms["rim"] = { value: new Color(RIM.color).multiplyScalar(RIM.strength) };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 rim;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += rim * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);");
  };
  return material;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const was = new Vector3();
const ease = (rate: number, seconds: number) => 1 - Math.exp(-rate * seconds);

function createCrow(model: AnimatedModel, first: CrowState) {
  const root = clone(model.root);
  const material = rimmed(toonMaterial());
  for (const mesh of skinnedIn(root)) {
    mesh.material = material;
    // Its shadow is a patch right below, which says where it is better than a long slanted one.
    mesh.castShadow = false;
    mesh.frustumCulled = false;
  }
  const wings = ["Wing1L", "Wing1R"].map((name) => root.getObjectByName(name)).filter((bone): bone is Bone => bone !== undefined);
  const holder = new Group();
  holder.rotation.order = "YXZ";
  holder.add(root);
  const mixer = new AnimationMixer(root);
  const action = (name: string) => {
    const clip = model.clips.find((each) => each.name === name);
    if (!clip) throw new Error(`The crow has no animation called ${name}`);
    return mixer.clipAction(clip);
  };
  const flap = action("Fast_Flying").play();
  const glide = action("Flying_Idle").setEffectiveWeight(0).play();
  const react = action("HitReact").setLoop(LoopOnce, 1);
  const death = action("Death").setLoop(LoopOnce, 1);
  death.clampWhenFinished = true;

  /** Where the rules have it, and where it is drawn. */
  const spot = { x: first.x, z: first.z };
  const drawn = new Vector3(first.x, first.height, first.z);
  const speed = { x: 0, z: 0 };
  const reach = Math.hypot(first.x, first.z) || 1;
  const outward = { x: first.x / reach, z: first.z / reach };
  let height = first.height;
  let yaw = Math.atan2(-first.x, -first.z);
  let bank = 0;
  let circle = 0;
  let around = first.id;
  let grounded = 0;
  let pecking = 0;
  let age = Math.max(Math.abs(first.x), Math.abs(first.z)) < ALREADY_HERE ? ARRIVAL.seconds : 0;
  let flash = 0;
  let jolt = 0;
  let joltAngle = 0;
  /** Seconds left, once it falls or leaves. */
  let dying: number | null = null;
  let leaving: number | null = null;
  let sinking = 0;

  /** Turns the nose the way it moves, leans into the turn, and points up or down with the climb. */
  function steer(vx: number, vz: number, climb: number, seconds: number): void {
    const before = yaw;
    if (Math.hypot(vx, vz) > 0.3) yaw += wrap(Math.atan2(vx, vz) - yaw) * ease(FOLLOW.turn, seconds);
    const turning = seconds > 0 ? wrap(yaw - before) / seconds : 0;
    const wanted = Math.max(-LEAN.most, Math.min(LEAN.most, -turning * LEAN.perTurn));
    bank += (wanted - bank) * ease(FOLLOW.turn, seconds);
    const peck = Math.max(0, Math.sin(pecking)) ** 2 * PECK.dip * grounded;
    holder.rotation.set(peck - Math.max(-0.7, Math.min(0.5, climb * LEAN.climb)) * (1 - grounded), yaw, bank * (1 - grounded));
  }

  function show(size: number): void {
    const shove = jolt * JOLT.meters;
    holder.position.set(drawn.x + Math.cos(joltAngle) * shove, drawn.y - HANG * 0.9 - grounded * SETTLED, drawn.z + Math.sin(joltAngle) * shove);
    holder.scale.setScalar(SCALE * Math.max(0.001, size));
  }

  function fly(state: CrowState, seconds: number): void {
    const { x, z, eating } = state;
    const follow = ease(FOLLOW.speed, seconds);
    if (seconds > 0) {
      speed.x += ((x - spot.x) / seconds - speed.x) * follow;
      speed.z += ((z - spot.z) / seconds - speed.z) * follow;
    }
    Object.assign(spot, { x, z });
    age += seconds;
    const before = height;
    height += (state.height - height) * ease(FOLLOW.height, seconds);
    grounded += (Number(eating) - grounded) * ease(10, seconds);
    if (eating) pecking += PECK.rate * seconds;
    // Nothing to fly to, so it goes round and round.
    const isWaiting = Math.hypot(speed.x, speed.z) < CIRCLE.below && height > 1;
    circle += (Number(isWaiting) - circle) * ease(3, seconds);
    around += CIRCLE.speed * seconds;
    const late = (1 - Math.min(1, age / ARRIVAL.seconds)) ** 2;
    was.copy(drawn);
    drawn.set(
      x + outward.x * ARRIVAL.out * late + Math.cos(around) * CIRCLE.radius * circle,
      height + HANG + ARRIVAL.up * late + Math.abs(Math.sin(pecking)) * PECK.hop * grounded,
      z + outward.z * ARRIVAL.out * late + Math.sin(around) * CIRCLE.radius * circle,
    );
    if (seconds > 0) steer((drawn.x - was.x) / seconds, (drawn.z - was.z) / seconds, (height - before) / seconds, seconds);
    glide.weight += (Number(isWaiting) - glide.weight) * ease(6, seconds);
    flap.weight = 1 - glide.weight;
    flap.timeScale = state.slowed ? 0.7 : state.scared ? 2.4 : 1.7;
    for (const wing of wings) wing.scale.setScalar(1 - grounded * (1 - FOLDED));
    show(Math.min(1, age * 5));
  }

  function fall(seconds: number): void {
    if (dying === null) return;
    dying = Math.max(0, dying - seconds);
    sinking -= FALL.gravity * seconds;
    const floor = HANG * 0.6;
    drawn.y = Math.max(floor, drawn.y + sinking * seconds);
    if (drawn.y === floor && sinking < 0) sinking = sinking < -2 ? -sinking * 0.3 : 0;
    const push = FALL.push * (dying / FALL.seconds);
    drawn.x += Math.cos(joltAngle) * push * seconds;
    drawn.z += Math.sin(joltAngle) * push * seconds;
    if (drawn.y > floor) holder.rotation.y += FALL.spin * seconds;
    show(Math.min(1, dying / FALL.shrink));
  }

  function depart(seconds: number): void {
    if (leaving === null) return;
    leaving = Math.max(0, leaving - seconds);
    drawn.x += speed.x * seconds;
    drawn.z += speed.z * seconds;
    drawn.y += DEPARTURE.climb * seconds;
    steer(speed.x, speed.z, DEPARTURE.climb, seconds);
    show(Math.min(1, (leaving / DEPARTURE.seconds) * 2));
  }

  return {
    holder,
    /** The middle of its body. */
    at: (): Vector3 => drawn,
    isOver: (): boolean => dying === 0 || leaving === 0,
    hit(angle: number): void {
      flash = FLASH.seconds;
      jolt = 1;
      joltAngle = angle;
      react.reset().setEffectiveWeight(2).play();
    },
    die(): void {
      dying = FALL.seconds;
      sinking = FALL.hop;
      flap.stop();
      glide.stop();
      react.stop();
      death.reset().play();
    },
    /** Flies on in its own direction, or straight away from the farm if it stood still. */
    leave(): void {
      leaving = DEPARTURE.seconds;
      grounded = 0;
      const pace = Math.hypot(speed.x, speed.z);
      if (pace > 1) return;
      const away = Math.hypot(drawn.x, drawn.z) || 1;
      Object.assign(speed, { x: (drawn.x / away) * CROW.speed, z: (drawn.z / away) * CROW.speed });
    },
    update(state: CrowState | null, seconds: number): void {
      flash = Math.max(0, flash - seconds);
      material.emissive.setScalar((flash / FLASH.seconds) * FLASH.strength);
      jolt = jolt < 0.01 ? 0 : jolt * Math.exp(-JOLT.rate * seconds);
      if (state) fly(state, seconds);
      else if (dying !== null) fall(seconds);
      else depart(seconds);
      mixer.update(seconds);
    },
    dispose(): void {
      holder.traverse((each) => {
        if (each instanceof SkinnedMesh) each.skeleton.dispose();
      });
      material.dispose();
    },
  };
}

type Crow = ReturnType<typeof createCrow>;

/** Every crow in the air, on a crop, falling or on its way out. */
export function createCrows(model: AnimatedModel) {
  const group = new Group();
  // Never shown. It keeps the shader on the graphics card, as in slugs.ts.
  const understudy = createCrow(model, { id: 0, x: 0, z: 0, height: 0, eating: false, full: false, scared: false, slowed: false });
  understudy.holder.visible = false;
  group.add(understudy.holder);
  const alive = new Map<number, Crow>();
  const going = new Set<Crow>();

  return {
    group,
    hit: (id: number, angle: number) => alive.get(id)?.hit(angle),
    /** Call before the next update, which no longer has this crow. */
    kill(id: number, angle: number): void {
      const crow = alive.get(id);
      if (!crow) return;
      alive.delete(id);
      crow.hit(angle);
      crow.die();
      going.add(crow);
    },
    /** Where a crow is drawn, if it is still there. */
    at: (id: number): Vector3 | null => alive.get(id)?.at() ?? null,
    /** Calls `each` with the spot below every crow, for its shadow. */
    eachSpot(each: (at: Vector3) => void): void {
      for (const crow of alive.values()) each(crow.at());
      for (const crow of going) each(crow.at());
    },
    update(states: readonly CrowState[], seconds: number): void {
      for (const [id, crow] of alive) {
        if (states.some((state) => state.id === id)) continue;
        alive.delete(id);
        crow.leave();
        going.add(crow);
      }
      for (const state of states) {
        let crow = alive.get(state.id);
        if (!crow) {
          crow = createCrow(model, state);
          alive.set(state.id, crow);
          group.add(crow.holder);
        }
        crow.update(state, seconds);
      }
      for (const crow of going) {
        crow.update(null, seconds);
        if (!crow.isOver()) continue;
        going.delete(crow);
        group.remove(crow.holder);
        crow.dispose();
      }
    },
  };
}
