import { AnimationMixer, type Bone, Color, DynamicDrawUsage, Group, InstancedMesh, LoopOnce, Matrix4, type MeshToonMaterial, Quaternion, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { tileCenter } from "../../../shared/field";
import type { CropId, CrowAct, Point } from "../../../shared/state";
import { CROW, FARM_HALF_SIZE, NIGHT_MAX_CROWS } from "../../../shared/tuning";
import { type Models, skinnedIn } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";

export interface CrowState extends Point {
  readonly id: number;
  /** Meters above the ground. */
  readonly height: number;
  readonly act: CrowAct;
  /** Seconds into the act, as the rules last had it. */
  readonly since: number;
  /** The tile it has picked, from "mark" on. */
  readonly target: number | null;
  /** What it carries off. */
  readonly loot: CropId | null;
  readonly full: boolean;
  readonly slowed: boolean;
  /** The Magpie Queen. */
  readonly queen?: boolean;
  /** The queen's marked tiles, in the order she skims them. */
  readonly marks?: readonly number[];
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
/** Folded wings, as a share of their size: on the ground, tucked to mark a crop, and tucked tight in a dive. */
const FOLDED = 0.52;
const TUCKED = { mark: 0.5, dive: 0.28 } as const;
/** Marking a crop it hangs still and cries: how far the head goes up and the body shakes, in radians and meters. */
const CRY = { rear: 0.55, seconds: 0.25, shake: 0.05 } as const;
/** Wingbeats a second, as a share of the recorded flap, for each act that flaps. */
const FLAP: Partial<Readonly<Record<CrowAct, number>>> = { carry: 2.6, flee: 2.6, dive: 0.4 };
const FLASH = { seconds: 0.13, strength: 0.8 } as const;
const JOLT = { meters: 0.35, rate: 7 } as const;
const FALL = { gravity: 11, push: 2.2, hop: 2.6, spin: 5, seconds: 1.15, shrink: 0.35 } as const;

/** A pale edge, so a dark bird stands out from dark ground at night. The queen's is a blue sheen. */
const RIM = { color: new Color(PALETTE.blue).lerp(new Color(PALETTE.cream), 0.6), strength: 1.3 } as const;
const SHEEN = { color: new Color(0x4f8cff), strength: 0.6 } as const;

function rimmed(material: MeshToonMaterial, look: { readonly color: Color; readonly strength: number } = RIM): MeshToonMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms["rim"] = { value: new Color(look.color).multiplyScalar(look.strength) };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 rim;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += rim * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);");
  };
  return material;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const was = new Vector3();
const ease = (rate: number, seconds: number) => 1 - Math.exp(-rate * seconds);

function createCrow(models: Models, first: CrowState) {
  const model = first.queen ? models.magpie : models.crow;
  const root = clone(model.root);
  const material = first.queen ? rimmed(toonMaterial(), SHEEN) : rimmed(toonMaterial());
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
  let lastAct: CrowAct = first.act;
  let since = first.since;
  /** Size of the wings, from tucked to open. */
  let tucked = 1;

  /** Hangs facing the crop it marked, head up for its cry, shaking a little. */
  function aim(tile: number, seconds: number): void {
    const { x, z } = tileCenter(tile);
    yaw += wrap(Math.atan2(x - drawn.x, z - drawn.z) - yaw) * ease(12, seconds);
    const cry = Math.max(0, 1 - since / CRY.seconds);
    holder.rotation.set(-CRY.rear * Math.sin(Math.min(1, since / CRY.seconds) * Math.PI), yaw, 0);
    drawn.x += (Math.random() - 0.5) * CRY.shake * cry;
  }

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
    const { x, z, act } = state;
    const eating = act === "peck";
    since = act === lastAct ? since + seconds : state.since;
    lastAct = act;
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
    const isWaiting = act === "circle" || (act !== "mark" && act !== "dive" && Math.hypot(speed.x, speed.z) < CIRCLE.below && height > 1);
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
    flap.timeScale = state.slowed ? 0.7 : (FLAP[act] ?? 1.7);
    const tuck = act === "mark" ? TUCKED.mark : act === "dive" ? TUCKED.dive : 1;
    tucked += (tuck - tucked) * ease(14, seconds);
    for (const wing of wings) wing.scale.setScalar(Math.min(tucked, 1 - grounded * (1 - FOLDED)));
    if (act === "mark" && state.target !== null) aim(state.target, seconds);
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
    hit(angle: number, strength: number): void {
      flash = FLASH.seconds;
      jolt = strength;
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

/** Stolen crops hanging below the crows that carry them, one draw for each kind of crop. */
function createLoot(models: Models) {
  const meshes = new Map(
    (["carrot", "tomato", "pumpkin", "mushroom"] as const).map((crop) => {
      const mesh = new InstancedMesh(models.prop(LOOT[crop].model), toonMaterial(), NIGHT_MAX_CROWS);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.visible = false;
      return [crop, mesh] as const;
    }),
  );
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const size = new Vector3();
  const spot = new Vector3();
  return {
    meshes: [...meshes.values()],
    clear(): void {
      for (const mesh of meshes.values()) mesh.count = 0;
    },
    put(crop: CropId, crow: Crow, clock: number): void {
      const mesh = meshes.get(crop);
      if (!mesh || mesh.count >= NIGHT_MAX_CROWS) return;
      // Swings a little below the claws.
      turn.setFromAxisAngle(Y_AXIS, crow.holder.rotation.y).multiply(swing.setFromAxisAngle(X_AXIS, Math.sin(clock * 9) * 0.35 + 0.4));
      mesh.setMatrixAt(mesh.count, matrix.compose(spot.copy(crow.at()).setY(crow.at().y - LOOT_BELOW), turn, size.setScalar(LOOT[crop].size)));
      mesh.count += 1;
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = true;
    },
    hide(): void {
      for (const mesh of meshes.values()) mesh.visible = mesh.count > 0;
    },
  };
}
const swing = new Quaternion();
const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
/** How far below the crow's middle the stolen crop hangs, in meters, and the size of each crop's model there. */
const LOOT_BELOW = 0.42;
export const LOOT: Readonly<Record<CropId, { readonly model: string; readonly size: number }>> = {
  carrot: { model: "Carrot_Crop", size: 0.75 },
  tomato: { model: "Tomato_Crop", size: 2.2 },
  pumpkin: { model: "Pumpkin_Crop", size: 0.9 },
  mushroom: { model: "MushroomPicked", size: 1.1 },
};

/** Every crow in the air, on a crop, falling or on its way out. */
export function createCrows(models: Models) {
  const group = new Group();
  const loot = createLoot(models);
  group.add(...loot.meshes);
  let clock = 0;
  // Never shown. It keeps the shader on the graphics card, as in slugs.ts.
  const understudy = createCrow(models, { id: 0, x: 0, z: 0, height: 0, act: "circle", since: 0, target: null, loot: null, full: false, slowed: false });
  understudy.holder.visible = false;
  group.add(understudy.holder);
  const alive = new Map<number, Crow>();
  const going = new Set<Crow>();

  return {
    group,
    hit: (id: number, angle: number, strength: number) => alive.get(id)?.hit(angle, strength),
    /** Call before the next update, which no longer has this crow. */
    kill(id: number, angle: number): void {
      const crow = alive.get(id);
      if (!crow) return;
      alive.delete(id);
      crow.hit(angle, 1);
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
      clock += seconds;
      loot.clear();
      for (const [id, crow] of alive) {
        if (states.some((state) => state.id === id)) continue;
        alive.delete(id);
        crow.leave();
        going.add(crow);
      }
      for (const state of states) {
        let crow = alive.get(state.id);
        if (!crow) {
          crow = createCrow(models, state);
          alive.set(state.id, crow);
          group.add(crow.holder);
        }
        crow.update(state, seconds);
        if (state.loot) loot.put(state.loot, crow, clock + state.id);
      }
      loot.hide();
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
