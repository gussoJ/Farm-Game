import { AnimationMixer, type BufferAttribute, Color, Group, LoopOnce, type MeshToonMaterial, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Point } from "../../../shared/state";
import { type AnimatedModel, type Models, skinnedIn } from "../art/models";
import { PALETTE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { beetlePose, type EnemyPose, spitterPose } from "./enemyPose";
import { stunFlash } from "./stunned";
import type { BeetleState, SpitterState } from "./phase2";
import { createThroatLights } from "./throatLights";

/** Meters long as drawn, and for the spitter meters tall, since its arms make it wide. Old Ironback is half again as big. */
const SIZE = { beetle: 1.45, ironback: 2.15, spitter: 1.25 } as const;
/** How quickly the picture follows the rules' place, facing and pose, per second. */
const FOLLOW = { place: 14, turn: 10, pose: 20 } as const;
/** Faster than this it walks, in meters per second. Charging and fleeing walk faster. */
const STILL = 0.25;
const FLASH = { seconds: 0.13, strength: 0.85 } as const;
/** How far a hit shoves the picture, in meters for the hardest, and how quickly it comes back. */
const JOLT = { meters: 0.3, rate: 9 } as const;
/** A staggered enemy flashes the cream of the warnings, this strongly, and lies this far over on its side, in radians. */
const STAGGER_GLOW = { color: new Color(PALETTE.cream), strength: 0.4 } as const;
const TIPPED = 0.55;
/** The throat lights this warm before a spit. */
const THROAT_GLOW = new Color(PALETTE.gold).lerp(new Color(PALETTE.carrot), 0.6).multiplyScalar(1.8);
/** A pale sickly edge, so a dark spitter stands out from dark ground at night. It warms with the throat as the spit comes. */
const RIM = new Color(PALETTE.grass).lerp(new Color(PALETTE.cream), 0.45).multiplyScalar(1.2);
/** Between spits the throat still smolders, so a spitter can be found in the dark: its low glow, how much of it comes and goes, and how often a second. */
const EMBER = { low: 0.3, swing: 0.12, beats: 0.8 } as const;
/** A death: seconds, and how high a finished beetle is thrown and how fast it spins. */
const DEATH = { seconds: 0.9, toss: 3.2, spin: 9, gravity: 12 } as const;
const SHIVER = 0.06;

type Kind = "beetle" | "spitter";
type State = BeetleState | SpitterState;

const target = new Vector3();
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const ease = (rate: number, seconds: number) => 1 - Math.exp(-rate * seconds);

/** How brightly the throat is lit, from 0 to 1: the windup, or the smolder below it. `clock` is the spitter's own seconds. */
export const throatGlow = (windup: number, clock: number): number => Math.max(windup, EMBER.low + EMBER.swing * Math.sin(clock * Math.PI * 2 * EMBER.beats));

/** Swells the points marked as throat around their own middle, and lights them and the body's edge. */
function throated(material: MeshToonMaterial, middle: Vector3, uniforms: { swell: { value: number }; glow: { value: number } }): MeshToonMaterial {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { sacMiddle: { value: middle }, throatColor: { value: THROAT_GLOW }, rim: { value: RIM } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float _sac;\nuniform float swell;\nuniform vec3 sacMiddle;\nvarying float vSac;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSac = _sac;\ntransformed = mix(transformed, sacMiddle + (transformed - sacMiddle) * swell, _sac);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float glow;\nuniform vec3 throatColor;\nuniform vec3 rim;\nvarying float vSac;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += throatColor * glow * vSac + mix(rim, throatColor, glow * glow) * (1.0 + glow) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);",
      );
  };
  return material;
}

/** The middle of the points marked as throat. */
function sacMiddle(mesh: SkinnedMesh): Vector3 {
  // The file names it with a leading underscore, as glTF asks of attributes of one's own.
  const sac = mesh.geometry.getAttribute("_sac") as BufferAttribute | undefined;
  const position = mesh.geometry.getAttribute("position");
  const middle = new Vector3();
  let count = 0;
  for (let index = 0; sac && index < sac.count; index += 1) {
    if (sac.getX(index) < 0.5) continue;
    middle.x += position.getX(index);
    middle.y += position.getY(index);
    middle.z += position.getZ(index);
    count += 1;
  }
  return middle.divideScalar(Math.max(1, count));
}

function createBrute(kind: Kind, model: AnimatedModel, first: Pick<State, "x" | "z" | "angle" | "act" | "since">, elite: boolean) {
  const root = clone(model.root);
  const uniforms = { swell: { value: 1 }, glow: { value: 0 } };
  const [mesh] = skinnedIn(root);
  if (!mesh) throw new Error(`The ${kind} model has no body`);
  const material = kind === "spitter" ? throated(toonMaterial(), sacMiddle(mesh), uniforms) : toonMaterial();
  for (const part of skinnedIn(root)) {
    part.material = material;
    // Spitters get a patch below instead, which keeps a full fight within its draws.
    part.castShadow = kind === "beetle";
    part.frustumCulled = false;
  }
  // The model's own size, so it can be fitted to the farm's meters.
  root.updateMatrixWorld(true);
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox?.getSize(new Vector3()) ?? new Vector3(1, 1, 1);
  const fit = SIZE[elite ? "ironback" : kind] / Math.max(kind === "spitter" ? box.y : Math.max(box.x, box.z), 0.001);
  const body = new Group();
  body.rotation.order = "YXZ";
  // Turned about its middle, so on its back it lies on the ground instead of sinking into it.
  root.position.y = -box.y / 2;
  body.position.y = box.y / 2;
  body.add(root);
  const holder = new Group();
  holder.add(body);
  holder.scale.setScalar(fit);

  const mixer = new AnimationMixer(root);
  const action = (name: string) => {
    const clip = model.clips.find((each) => each.name === name);
    if (!clip) throw new Error(`The ${kind} has no animation called ${name}`);
    return mixer.clipAction(clip);
  };
  const walk = action("Walk").play();
  const idle = action("Idle").setEffectiveWeight(0).play();
  const flinch = action(kind === "beetle" ? "HitRecieve" : "HitReact").setLoop(LoopOnce, 1);
  const death = action("Death").setLoop(LoopOnce, 1);
  death.clampWhenFinished = true;

  const at = new Vector3(first.x, 0, first.z);
  let yaw = Math.PI / 2 - first.angle;
  let act: State["act"] = first.act;
  let since = first.since;
  let staggered = 0;
  let clock = 0;
  let flash = 0;
  let jolt = 0;
  let joltAngle = 0;
  let dying: number | null = null;
  let thrown = { height: 0, speed: 0 };
  let finished = false;
  let flungTo: Point | null = null;
  const pose: { -readonly [Key in keyof EnemyPose]: number } = { ...(kind === "beetle" ? beetlePose("march", 0) : spitterPose("creep", 0)) };

  function hold(seconds: number): void {
    const wanted = kind === "beetle" ? beetlePose(act as BeetleState["act"], since) : spitterPose(act as SpitterState["act"], since);
    const follow = ease(FOLLOW.pose, seconds);
    for (const key of Object.keys(pose) as (keyof EnemyPose)[]) pose[key] += (wanted[key] - pose[key]) * follow;
  }

  function show(): void {
    const shove = jolt * JOLT.meters;
    const shake = pose.shiver * SHIVER;
    holder.position.set(at.x + Math.cos(joltAngle) * shove + (Math.random() - 0.5) * shake, pose.lift + thrown.height, at.z + Math.sin(joltAngle) * shove + (Math.random() - 0.5) * shake);
    body.rotation.set(-pose.pitch, yaw, pose.wobble * 0.5 + pose.flip * Math.PI + pose.tip * TIPPED);
    body.scale.set(pose.wide, pose.tall, pose.long);
    uniforms.swell.value = pose.swell;
    uniforms.glow.value = throatGlow(pose.glow, clock);
    material.emissive.copy(STAGGER_GLOW.color).multiplyScalar(staggered * stunFlash(since) * STAGGER_GLOW.strength).addScalar((flash / FLASH.seconds) * FLASH.strength);
  }

  function fall(seconds: number): void {
    if (dying === null) return;
    dying = Math.max(0, dying - seconds);
    const left = dying / DEATH.seconds;
    if (flungTo) at.lerp(target.set(flungTo.x, 0, flungTo.z), ease(FOLLOW.place, seconds));
    if (finished && (kind === "beetle" || flungTo)) {
      thrown = { height: Math.max(0, thrown.height + thrown.speed * seconds), speed: thrown.speed - DEATH.gravity * seconds };
      yaw += DEATH.spin * seconds;
      pose.flip = Math.min(1, pose.flip + seconds * 3);
    }
    if (finished && kind === "spitter") pose.swell += seconds * 6 * Math.max(0, left - 0.3);
    const gone = Math.min(1, left / 0.35);
    holder.scale.setScalar(fit * gone);
  }

  return {
    holder,
    at: (): Point => at,
    /** How brightly its throat is lit now, from 0 to 1. */
    glow: (): number => uniforms.glow.value,
    isOver: (): boolean => dying === 0,
    /** `strength` is about 1 for the hardest hits. */
    hit(angle: number, strength: number): void {
      flash = FLASH.seconds;
      jolt = Math.max(jolt, strength);
      joltAngle = angle;
      if (strength > 0.5) flinch.reset().setEffectiveWeight(strength).play();
    },
    /** A finishing blow throws a beetle over and away, and pops a spitter's throat. A Brawler's throws either as far as `to`. */
    die(angle: number, byFinish: boolean, to: Point | null = null): void {
      dying = DEATH.seconds;
      finished = byFinish;
      flungTo = to;
      joltAngle = angle;
      jolt = 1;
      thrown = { height: 0, speed: byFinish && (kind === "beetle" || to) ? DEATH.toss : 0 };
      walk.stop();
      idle.stop();
      flinch.stop();
      death.reset().play();
    },
    update(state: State | null, seconds: number): void {
      clock += seconds;
      flash = Math.max(0, flash - seconds);
      jolt = jolt < 0.01 ? 0 : jolt * Math.exp(-JOLT.rate * seconds);
      if (state) {
        const moved = Math.hypot(state.x - at.x, state.z - at.z);
        at.lerp(target.set(state.x, 0, state.z), ease(FOLLOW.place, seconds));
        yaw += wrap(Math.PI / 2 - state.angle - yaw) * ease(FOLLOW.turn, seconds);
        if (state.act !== act) [act, since] = [state.act, state.since];
        else since += seconds;
        staggered += (Number(state.act === "staggered") - staggered) * ease(8, seconds);
        const pace = seconds > 0 ? moved / seconds : 0;
        const walking = pace > STILL || act === "flipped" || act === "scrape" || act === "dig";
        idle.weight += (Number(!walking) - idle.weight) * ease(8, seconds);
        walk.weight = 1 - idle.weight;
        // On its back, the legs wave fast in the air; scraping, it paws the ground.
        walk.timeScale = act === "flipped" ? 3 : act === "scrape" || act === "dig" ? 2.2 : act === "charge" ? 2.4 : 0.6 + pace * 0.6;
        hold(seconds);
      } else fall(seconds);
      show();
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

type Brute = ReturnType<typeof createBrute>;

/** Every beetle and spitter on the farm, and the ones falling over or popping. */
export function createBrutes(models: Models) {
  const group = new Group();
  const alive = new Map<string, Brute>();
  const going = new Set<Brute>();
  const key = (kind: Kind, id: number) => `${kind}${id}`;
  // Never shown. It keeps the throat's shader on the graphics card, as in slugs.ts, so the first spitter of a night does not stutter.
  const understudy = createBrute("spitter", models.spitter, { x: 0, z: 0, angle: 0, act: "creep", since: 0 }, false);
  understudy.holder.visible = false;
  const lights = createThroatLights(THROAT_GLOW);
  group.add(understudy.holder, lights.mesh);

  function sync(kind: Kind, states: readonly State[], seconds: number): void {
    for (const state of states) {
      const name = key(kind, state.id);
      let brute = alive.get(name);
      if (!brute) {
        const elite = "elite" in state && state.elite;
        brute = createBrute(kind, elite ? models.ironback : models[kind], state, elite);
        alive.set(name, brute);
        group.add(brute.holder);
      }
      brute.update(state, seconds);
      if (kind === "spitter") lights.put(brute.at(), brute.glow());
    }
  }

  return {
    group,
    at: (kind: Kind, id: number): Point | null => alive.get(key(kind, id))?.at() ?? null,
    /** Calls `each` with the spot below every spitter, for its shadow patch. */
    eachSpitter(each: (at: Point) => void): void {
      for (const [name, brute] of alive) if (name.startsWith("spitter")) each(brute.at());
    },
    hit: (kind: Kind, id: number, angle: number, strength: number) => alive.get(key(kind, id))?.hit(angle, strength),
    /** Call before the next update, which no longer has this one. */
    kill(kind: Kind, id: number, angle: number, finished: boolean, to?: Point): void {
      const brute = alive.get(key(kind, id));
      if (!brute) return;
      alive.delete(key(kind, id));
      brute.die(angle, finished, to);
      going.add(brute);
    },
    update(beetles: readonly BeetleState[], spitters: readonly SpitterState[], seconds: number): void {
      const seen = new Set([...beetles.map((each) => key("beetle", each.id)), ...spitters.map((each) => key("spitter", each.id))]);
      for (const [name, brute] of alive) {
        if (seen.has(name)) continue;
        alive.delete(name);
        brute.die(0, false);
        going.add(brute);
      }
      lights.clear();
      sync("beetle", beetles, seconds);
      sync("spitter", spitters, seconds);
      for (const brute of going) {
        brute.update(null, seconds);
        if (!brute.isOver()) continue;
        going.delete(brute);
        group.remove(brute.holder);
        brute.dispose();
      }
    },
  };
}
