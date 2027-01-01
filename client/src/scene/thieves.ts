import { AnimationMixer, BufferAttribute, type BufferGeometry, Color, Group, LoopOnce, Mesh, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { CropId, Point } from "../../../shared/state";
import { POISE } from "../../../shared/tuning";
import { type Models, skinnedIn } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { LOOT } from "./crows";
import type { HarvesterState } from "./phase2";
import { THROW, thrownArc } from "./slugPose";
import { stunFlash } from "./stunned";
import { type ThiefPose, thiefPose } from "./thiefPose";

/** Bigger than the file has it, so it reads from the game's height beside a slug. */
const SIZE = 1.4;
const FOLLOW = { turn: 16, pose: 20 } as const;
/** Its little legs go round this often for each meter it runs, and slower than this it stands. */
const STEPS = { perMeter: 0.85, still: 0.4 } as const;
const FLASH = { seconds: 0.13, strength: 0.8 } as const;
const JOLT = { meters: 0.22, rate: 9 } as const;
const STUN = { color: new Color(PALETTE.cream), strength: 0.4, roll: 1.2, lift: 0.16 } as const;
/** What lets a small gray body be found in the dark: a little light of its own, and a gold one a lot. */
const GLOW = { plain: new Color(PALETTE.cream).multiplyScalar(0.1), gold: new Color(PALETTE.gold).multiplyScalar(0.3) } as const;
const DEATH = { seconds: 0.75, up: 3.4, gravity: 13, spin: 11, shrinksFrom: 0.35 } as const;
/** Gone into the trees, or sent away by the morning. */
const SINK_SECONDS = 0.35;
/** Where a crop sits in its mouth and the sack on its back, in the meters of the file: forward, up, and how much of its own size each has. */
const MOUTH = { forward: 0.62, up: 0.2, size: 0.85 } as const;
export const BACK = { behind: 0.12, up: 0.44, size: 0.95, lean: -0.22, sway: 0.13 } as const;
/** Where its tail grows. */
const TAIL = { behind: 0.36, up: 0.14 } as const;
/** Puffs of dust behind it, and glints off a gold one, a second. */
const DUST = 7;
const GLINTS = 9;

const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const ease = (rate: number, seconds: number): number => 1 - Math.exp(-rate * seconds);

/** The same body painted gold: its light and dark stay, and so do the white and the black of its eyes. */
export function gilded(geometry: BufferGeometry): BufferGeometry {
  const copy = geometry.clone();
  const colors = copy.getAttribute("color");
  const gold = new Color(PALETTE.gold);
  const tint = new Color();
  const painted = new Float32Array(colors.count * 3);
  for (let index = 0; index < colors.count; index += 1) {
    tint.fromBufferAttribute(colors, index);
    const light = tint.r * 0.3 + tint.g * 0.59 + tint.b * 0.11;
    const isEye = light > 0.7 || light < 0.045;
    (isEye ? tint : tint.copy(gold).multiplyScalar(Math.min(1.1, 0.5 + light * 2.2))).toArray(painted, index * 3);
  }
  return copy.setAttribute("color", new BufferAttribute(painted, 3));
}

function createThief(models: Models, geometry: BufferGeometry, isGold: boolean) {
  const root = clone(models.harvester.root);
  const material = toonMaterial();
  for (const part of skinnedIn(root)) Object.assign(part, { geometry, material, castShadow: true, frustumCulled: false });
  const body = new Group();
  body.rotation.order = "YXZ";
  body.add(root);
  const holder = new Group();
  holder.add(body);
  const carried = toonMaterial();
  const held = (name: string, inGold = false): Mesh => {
    const mesh = new Mesh(inGold ? gilded(models.prop(name)) : models.prop(name), carried);
    mesh.castShadow = true;
    body.add(mesh);
    return mesh;
  };
  const ears = held("ThiefEars", isGold);
  const tail = held("ThiefTail", isGold);
  // Too small for a shadow to be missed, and every shadow is one more draw.
  for (const small of [ears, tail]) small.castShadow = false;
  const sack = isGold ? held("GoldSack") : null;
  let loot: { readonly crop: CropId; readonly mesh: Mesh } | null = null;

  const mixer = new AnimationMixer(root);
  const action = (name: string) => {
    const clip = models.harvester.clips.find((each) => each.name === name);
    if (!clip) throw new Error(`The harvester pest has no animation called ${name}`);
    return mixer.clipAction(clip);
  };
  const walk = action("Walk").play();
  const idle = action("Idle").setEffectiveWeight(0).play();
  const bite = action("Bite_Front").setEffectiveWeight(0).play();
  const flinch = action("HitRecieve").setLoop(LoopOnce, 1);

  let last: Point | null = null;
  let act: HarvesterState["act"] = "run";
  let since = 0;
  let yaw = 0;
  let clock = 0;
  let flash = 0;
  let jolt = 0;
  let joltAngle = 0;
  let over = 0;
  let thrown: { readonly from: Point; age: number } | null = null;
  let dying: number | null = null;
  let leaving: number | null = null;
  let flung: Point | null = null;
  const pose: { -readonly [Key in keyof ThiefPose]: number } = { ...thiefPose("run", 0, 0, 0) };

  /** The crop in its mouth: a new one when it has just been taken, none when it has let go. */
  function hold(crop: CropId | null): void {
    if (crop === (loot?.crop ?? null)) return;
    if (loot) body.remove(loot.mesh);
    loot = crop && { crop, mesh: held(LOOT[crop].model) };
  }

  function carry(): void {
    const bounce = Math.sin(clock * 26);
    ears.rotation.x = -0.12 + bounce * 0.05 - pose.shiver * 0.2;
    tail.position.set(0, TAIL.up, -TAIL.behind);
    tail.rotation.set(0.15 + bounce * 0.12, Math.sin(clock * 9) * 0.5, 0);
    if (loot) {
      loot.mesh.position.set(0, MOUTH.up + bounce * 0.02, MOUTH.forward);
      loot.mesh.rotation.set(0.5, 0, 1.35 + bounce * 0.08);
      loot.mesh.scale.setScalar(LOOT[loot.crop].size * MOUTH.size);
    }
    if (!sack) return;
    sack.position.set(0, BACK.up + Math.abs(bounce) * 0.05, -BACK.behind);
    sack.rotation.set(BACK.lean, 0, Math.sin(clock * 13) * BACK.sway);
    sack.scale.set(BACK.size, BACK.size * (1 - Math.abs(bounce) * 0.08), BACK.size);
  }

  /** The picture of a death, from 0 to 1: up it goes, over and over, and is gone before it lands a second time. */
  function fall(): { readonly up: number; readonly turn: number; readonly size: number } {
    if (dying === null) return { up: 0, turn: 0, size: leaving === null ? 1 : leaving / SINK_SECONDS };
    const age = DEATH.seconds - dying;
    return { up: Math.max(0, DEATH.up * age - (DEATH.gravity * age * age) / 2), turn: age * DEATH.spin, size: Math.min(1, dying / DEATH.seconds / DEATH.shrinksFrom) };
  }

  function show(): void {
    if (!last) return;
    const flight = thrown ? thrownArc(thrown.from, last, thrown.age) : { ...last, up: 0, flip: 0 };
    const { up, turn, size } = fall();
    const shove = jolt * JOLT.meters;
    const shake = pose.shiver * 0.05;
    holder.position.set(flight.x + Math.cos(joltAngle) * shove + (Math.random() - 0.5) * shake, over + pose.lift + pose.tip * STUN.lift + flight.up + up, flight.z + Math.sin(joltAngle) * shove + (Math.random() - 0.5) * shake);
    holder.scale.setScalar(SIZE * size);
    body.rotation.set(pose.pitch - flight.flip - turn, yaw + pose.look, pose.roll + pose.tip * STUN.roll);
    body.scale.set(1 + (1 - pose.tall) * 0.5, pose.tall, pose.long);
    carry();
  }

  return {
    holder,
    at: (): Point | null => last,
    isOver: (): boolean => dying === 0 || leaving === 0,
    hit(angle: number, strength: number): void {
      [flash, jolt, joltAngle] = [FLASH.seconds, Math.max(jolt, strength), angle];
      if (strength > 0.4) flinch.reset().setEffectiveWeight(strength).play();
    },
    toss(): void {
      if (last) thrown = { from: last, age: -THROW.wait };
    },
    die(angle: number, to?: Point): void {
      [dying, joltAngle, jolt, flung] = [DEATH.seconds, angle, 1, to ?? null];
      hold(null);
      if (sack) sack.visible = false;
    },
    leave(): void {
      leaving = SINK_SECONDS;
    },
    /** `lift`: how high whatever it runs over stands. Returns the meters it ran. */
    update(state: HarvesterState, lift: number, seconds: number): number {
      const meters = last ? Math.hypot(state.x - last.x, state.z - last.z) : 0;
      if (!last) yaw = Math.PI / 2 - state.angle;
      last = { x: state.x, z: state.z };
      if (state.act !== act) [act, since] = [state.act, state.since];
      else since += seconds;
      const pace = seconds > 0 ? meters / seconds : 0;
      // A shove moves it and does not turn it.
      yaw += wrap(Math.PI / 2 - state.angle - yaw) * ease(FOLLOW.turn, seconds);
      over += (lift - over) * ease(14, seconds);
      hold(state.loot);
      const isRunning = pace > STEPS.still && (act === "run" || act === "carry");
      const soft = ease(12, seconds);
      bite.weight += (Number(act === "take") - bite.weight) * soft;
      idle.weight += (Number(!isRunning && act !== "take") - idle.weight) * soft;
      walk.weight = Math.max(0, 1 - bite.weight - idle.weight);
      walk.timeScale = Math.max(0.6, pace * STEPS.perMeter);
      bite.timeScale = 1.7;
      const wanted = thiefPose(act, since, isRunning ? 1 : 0, clock);
      const follow = ease(FOLLOW.pose, seconds);
      for (const key of Object.keys(pose) as (keyof ThiefPose)[]) pose[key] += (wanted[key] - pose[key]) * follow;
      return isRunning ? meters : 0;
    },
    animate(seconds: number): void {
      clock += seconds;
      flash = Math.max(0, flash - seconds);
      jolt = jolt < 0.01 ? 0 : jolt * Math.exp(-JOLT.rate * seconds);
      if (thrown) thrown.age += seconds;
      if (thrown && thrown.age >= THROW.seconds) thrown = null;
      if (dying !== null) dying = Math.max(0, dying - seconds);
      if (leaving !== null) leaving = Math.max(0, leaving - seconds);
      if (flung && last) last = { x: last.x + (flung.x - last.x) * ease(9, seconds), z: last.z + (flung.z - last.z) * ease(9, seconds) };
      const lit = act === "staggered" && dying === null ? stunFlash(Math.min(since, POISE.stagger)) * STUN.strength : 0;
      material.emissive.copy(isGold ? GLOW.gold : GLOW.plain).lerp(STUN.color, lit).addScalar((flash / FLASH.seconds) * FLASH.strength);
      carried.emissive.copy(isGold ? GLOW.gold : GLOW.plain);
      show();
      mixer.update(seconds);
    },
    dispose(): void {
      holder.traverse((each) => {
        if (each instanceof SkinnedMesh) each.skeleton.dispose();
      });
      material.dispose();
      carried.dispose();
    },
  };
}

type Thief = ReturnType<typeof createThief>;

interface Air {
  readonly dust: (at: Point) => void;
  readonly glint: (at: Vector3) => void;
}

/** Every harvester pest on the farm, plain or gold, and those just stopped or gone. */
export function createThieves(models: Models, { dust, glint }: Air) {
  const [mesh] = skinnedIn(models.harvester.root);
  if (!mesh) throw new Error("The harvester pest's model has no body");
  const skins = { plain: mesh.geometry, gold: gilded(mesh.geometry) };
  const group = new Group();
  const alive = new Map<number, Thief>();
  const going = new Set<Thief>();
  const spot = new Vector3();

  function part(id: number, how: (thief: Thief) => void): void {
    const thief = alive.get(id);
    if (!thief) return;
    alive.delete(id);
    how(thief);
    going.add(thief);
  }

  return {
    group,
    at: (id: number): Point | null => alive.get(id)?.at() ?? null,
    hit: (id: number, angle: number, strength: number) => alive.get(id)?.hit(angle, strength),
    toss: (id: number) => alive.get(id)?.toss(),
    /** Call before the next update, which no longer has this one. */
    kill(id: number, angle: number, to?: Point): void {
      part(id, (thief) => {
        thief.die(angle, to);
      });
    },
    update(states: readonly HarvesterState[], liftAt: (at: Point) => number, seconds: number): void {
      for (const id of alive.keys()) {
        if (!states.some((state) => state.id === id)) part(id, (thief) => {
          thief.leave();
        });
      }
      for (const state of states) {
        const thief = alive.get(state.id) ?? createThief(models, state.loaded ? skins.gold : skins.plain, state.loaded === true);
        if (!alive.has(state.id)) {
          alive.set(state.id, thief);
          group.add(thief.holder);
        }
        const ran = thief.update(state, liftAt(state), seconds);
        if (ran > 0 && Math.random() < DUST * seconds) dust(state);
        if (state.loaded && Math.random() < GLINTS * seconds) glint(spot.set(state.x, 0.9, state.z));
      }
      for (const thief of [...alive.values(), ...going]) thief.animate(seconds);
      for (const thief of going) {
        if (!thief.isOver()) continue;
        going.delete(thief);
        group.remove(thief.holder);
        thief.dispose();
      }
    },
  };
}
