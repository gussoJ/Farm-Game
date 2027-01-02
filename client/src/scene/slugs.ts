import { AnimationMixer, type BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, LoopOnce, Matrix4, type MeshToonMaterial, Quaternion, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Point, SlugAct, Temper } from "../../../shared/state";
import { NIGHT_MAX_SLUGS, POISE } from "../../../shared/tuning";
import { type AnimatedModel, merge, type Models, skinnedIn } from "../art/models";
import { BLOATED_COLORS, PALETTE, SLUG_COLORS, SLUG_SHAPE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import { BALL, ballOf, beatOf, BLOATED_LOOK, bloatedPose, glowOf } from "./bloat";
import type { Decals } from "./decals";
import { dazedPose, slugPose, stunnedPose, TEMPER_LOOKS, THROW, thrownArc } from "./slugPose";
import { stunFlash } from "./stunned";
import { createThroatLights } from "./throatLights";

/** Roughly 1.5 m long. */
const SHAPE = new Vector3(...SLUG_SHAPE);
/** A slug in glue: how far it stretches, and how fast it pulls. */
const GLUE_PULL = { stretch: 0.45, rate: 3.2 } as const;
const TURN_RATE = 6;
const FLASH_SECONDS = 0.12;
/** White, but short of the brightness that glows. */
const FLASH_STRENGTH = 0.75;
/** A death: seconds in all, share spent swelling up, how flat the splat gets, and share left when it starts to fade. */
const DEATH = { seconds: 0.7, swell: 0.12, flat: 0.12, fade: 0.55 } as const;
/** Hits at least this hard play the flinch as well. */
const HEAVY_HIT = 0.5;
/** How quickly the drawn pose follows the act, per second. Fast, but never a jump. */
const POSE_RATE = 22;
const POSE_KEYS = ["long", "tall", "wide", "rear", "wobble", "shiver", "tip"] as const;
/** Stunned, it lies this far over on its side, in radians, lifted this many meters so it does not sink into the soil. */
const TIPPED = { roll: 1.2, lift: 0.2 } as const;
/** The cream of the warnings, which a stunned slug flashes, and how strongly. */
const STUN_FLASH = { color: new Color(PALETTE.cream), strength: 0.4 } as const;
/** Meters it trembles before a lunge, and how far rearing lifts its middle. */
const SHIVER = 0.07;
const REAR_LIFT = 0.25;
/** It turns quickly to aim a lunge, per second. */
const AIM_TURN_RATE = 18;
/** Greedy slugs are plain pink, bold ones dark, shy ones pale. Multiplies the painted colors. */
const TEMPER_SKIN: Readonly<Record<Temper, Color>> = { greedy: new Color(1, 1, 1), bold: new Color(0.66, 0.46, 0.56), shy: new Color(1.22, 1.18, 1.25) };
/** How far a hit shoves a slug, in meters, and how quickly it slides back. Only the picture moves. */
const KNOCKBACK = 0.2;
const KNOCKBACK_RATE = 9;
/** A fed slug swells up, wobbles and settles again. */
const BURP_SECONDS = 0.9;
const BURP_WOBBLES = 3;
/** Furthest a slug can be from the crop it just finished, in meters. */
const BURP_REACH = 0.5;
/** Waves run along the belly from tail to head: radians for each meter crawled. */
const WAVES_PER_METER = 17;
/** Speed at which it crawls with all its might, in meters per second. */
const FULL_EFFORT = 0.5;
/** A slug that leaves the farm, or that the morning sends away, sinks into the ground. */
const SINK_SECONDS = 0.4;
/** A shiny trail: one drop for every so many meters, dropped behind the middle, fading over some seconds. */
const SLIME = { every: 0.28, behind: 0.5, length: 0.3, width: 0.2, strength: 0.38, life: 6, color: new Color(SLUG_COLORS.foot).lerp(new Color(PALETTE.cream), 0.55) } as const;
/** Covered in tomato: how far the skin turns red, and the size of the mess on its back. */
const SAUCE = { skin: new Color(1, 0.45, 0.4), wide: 0.74, tall: 0.72, long: 0.98, up: 0.36, rate: 9 } as const;
/** A bloated slug: its skin, the light it gives off, and how strongly its body shows that light. */
const BLOATED_SKIN = new Color(...BLOATED_COLORS.skin);
const GOO = new Color(BLOATED_COLORS.goo);
const INNER_LIGHT = { calm: 0.45, last: 0.8 } as const;
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

export interface SlugState extends Point {
  readonly id: number;
  readonly act: SlugAct;
  /** Seconds into the act, as the rules last had it. The picture counts on from there. */
  readonly since: number;
  /** Which way it faces, or lunges. */
  readonly angle: number;
  readonly temper: Temper;
  /** Has eaten, and is on its way out. */
  readonly full: boolean;
  /** Covered in tomato. */
  readonly slowed: boolean;
  /** Seconds of its meal eaten so far, if known. */
  readonly meal?: number;
  /** Held in a glue trap: it strains forward and stretches. */
  readonly stuck?: boolean;
  /** Seconds left of being staggered, when the boot can finish it. Missing means none. */
  readonly staggered?: number;
  /** Swollen, and about to burst by a player or a wall. */
  readonly bloated?: boolean;
  /** How far along to its burst a bloated one is, from 0 to 1: see bloat.ts. */
  readonly fuse?: number;
}

interface Crawl {
  readonly wave: { value: number };
  readonly effort: { value: number };
  /** How far the body is drawn out to a ball, from 0 to 1. Only a bloated one's is. */
  readonly ball: { value: number };
}

const glsl = (value: number): string => value.toFixed(3);
const MIDDLE = `vec3(0.0, ${glsl(BALL.up)}, ${glsl(BALL.along)})`;

/** Makes the lower half of the body swell and shrink in waves, and a bloated one round. All the work is on the graphics card. */
function rippling(material: MeshToonMaterial, { wave, effort, ball }: Crawl): MeshToonMaterial {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { wave, effort, ball });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float wave;\nuniform float effort;\nuniform float ball;").replace(
      "#include <skinning_vertex>",
      // The ball comes after the bones, or those that move its mouth would pull bits of it off the ball.
      /* glsl */ `#include <skinning_vertex>
      vec3 body = transformed - ripple;
      body = mix(body, ${MIDDLE} + normalize(body - ${MIDDLE}) * ${glsl(BALL.radius)}, round);
      if (round > 0.0) transformed = vec3(body.x, max(body.y, 0.0), body.z) + ripple;`,
    ).replace(
      "#include <begin_vertex>",
      /* glsl */ `#include <begin_vertex>
      float round = ball * (1.0 - smoothstep(${BALL.stalks.map(glsl).join(", ")}, transformed.y));
      float low = (1.0 - smoothstep(0.2, 1.5, position.y)) * effort;
      float swell = sin(position.z * 6.5 - wave);
      transformed.x *= 1.0 + swell * 0.17 * low;
      transformed.y += (swell + 1.0) * 0.1 * low * smoothstep(0.0, 0.3, position.y);
      vec3 ripple = transformed - position;`,
    );
  };
  return material;
}

function createSlug(model: AnimatedModel, geometry: BufferGeometry, slime: Decals, temper: Temper, isBloated = false) {
  const root = clone(model.root);
  const parts = skinnedIn(root);
  const [first] = parts;
  if (!first) throw new Error("The slug model has no parts");
  const crawl: Crawl = { wave: { value: 0 }, effort: { value: 0 }, ball: { value: 0 } };
  const material = rippling(toonMaterial(), crawl);
  const mesh = new SkinnedMesh(geometry, material);
  first.parent?.add(mesh);
  mesh.bind(first.skeleton, first.bindMatrix);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  for (const part of parts) part.removeFromParent();
  const holder = new Group();
  holder.rotation.order = "YXZ";
  holder.add(root);
  holder.scale.copy(SHAPE);
  const look = isBloated ? BLOATED_LOOK : { ...TEMPER_LOOKS[temper], tall: 1 };
  const skin = isBloated ? BLOATED_SKIN : TEMPER_SKIN[temper];

  const mixer = new AnimationMixer(root);
  const action = (name: string) => {
    const clip = model.clips.find((each) => each.name === name);
    if (!clip) throw new Error(`The slug has no animation called ${name}`);
    return mixer.clipAction(clip);
  };
  const walk = action("Walk").play();
  const bite = action("Bite_Front").setEffectiveWeight(0).play();
  const flinch = action("HitRecieve").setLoop(LoopOnce, 1);
  walk.timeScale = 0.8;
  let last: Point | null = null;
  let act: SlugAct = "crawl";
  let since = 0;
  let yaw = 0;
  let pace = 0;
  /** The pose as drawn, which follows the wanted one quickly but never jumps. */
  const pose = { long: 1, tall: 1, wide: 1, rear: 0, wobble: 0, shiver: 0, tip: 0 };
  /** Seconds into its stagger, or null. */
  let stunned: number | null = null;
  /** Thrown off a crop: where it ate, and seconds since the word of it. */
  let thrown: { readonly from: Point; age: number } | null = null;
  let flash = 0;
  /** How hard the last hit was, from 0 to about 1, fading to 0. */
  let jolt = 0;
  let joltAngle = 0;
  let burp = 0;
  /** Seconds until it is gone, once it has been killed, or once it leaves. */
  let dying: number | null = null;
  let leaving: number | null = null;
  /** How much of it is covered in tomato, from 0 to 1. */
  let sauce = 0;
  let sinceSlime = 0;
  /** How hard it pulls at the glue, from 0 to 1, and how long it has. */
  let strain = 0;
  let pulling = 0;
  /** A bloated one: how near it is to its burst, and the beats its glow has had. */
  let fuse = 0;
  let beats = 0;

  /** Pressed flat by a hit, blown up by a meal, splatted at the end of a death, on top of what it is doing. */
  function shape(): void {
    const t = (burp / BURP_SECONDS) * Math.PI;
    const full = Math.sin(t) * (0.16 + 0.1 * Math.sin(t * 2 * BURP_WOBBLES));
    const splat = dying === null ? null : 1 - dying / DEATH.seconds;
    const swell = splat === null ? 0 : Math.max(0, 1 - splat / DEATH.swell) * (splat < DEATH.swell ? splat / DEATH.swell : 0) * 0.35;
    const flat = splat === null ? 1 : Math.max(DEATH.flat, 1 - Math.max(0, splat - DEATH.swell) * 6);
    const sunk = leaving !== null ? leaving / SINK_SECONDS : 1;
    const gone = splat === null ? 1 : Math.min(1, (1 - splat) / (1 - DEATH.fade));
    const size = look.size * sunk * gone;
    const wide = (1 + jolt * 0.3 + full + swell + (1 - flat) * 0.7) * pose.wide * look.wide * size;
    const tall = (1 - jolt * 0.35 + full * 1.6 + swell) * pose.tall * look.tall * flat * size;
    // Stuck in glue it pulls itself long and thin, and sags back.
    const pull = strain * Math.sin(pulling * GLUE_PULL.rate) ** 2 * GLUE_PULL.stretch;
    holder.scale.set(SHAPE.x * wide * (1 - pull * 0.5), SHAPE.y * tall * (1 - pull * 0.3), SHAPE.z * pose.long * look.long * size * (1 + (1 - flat) * 0.4) * (1 + pull));
    if (!last) return;
    const flight = thrown ? thrownArc(thrown.from, last, thrown.age) : { ...last, up: 0, flip: 0 };
    holder.rotation.set(-pose.rear + jolt * 0.25 - flight.flip, yaw + pose.wobble * 0.5, pose.wobble * 0.4 + pose.tip * TIPPED.roll);
    const shove = jolt * KNOCKBACK;
    const shake = pose.shiver * SHIVER;
    holder.position.set(
      flight.x + Math.cos(joltAngle) * shove + (Math.random() - 0.5) * shake,
      0.02 + Math.max(0, pose.rear) * REAR_LIFT + pose.tip * TIPPED.lift + flight.up,
      flight.z + Math.sin(joltAngle) * shove + (Math.random() - 0.5) * shake,
    );
  }

  /** Moves the belly and leaves slime behind, both by how far it crawled. */
  function creep(meters: number, seconds: number): void {
    const { wave, effort } = crawl;
    wave.value += meters * WAVES_PER_METER;
    const speed = seconds > 0 ? meters / seconds : 0;
    effort.value += (Math.min(1, speed / FULL_EFFORT) - effort.value) * (1 - Math.exp(-8 * seconds));
    pace = effort.value;
    walk.timeScale = 0.25 + 0.6 * effort.value * (1 - sauce * 0.5);
    sinceSlime += meters;
    if (sinceSlime < SLIME.every || !last) return;
    sinceSlime = 0;
    const turn = holder.rotation.y;
    const spot = { x: last.x - Math.sin(turn) * SLIME.behind, z: last.z - Math.cos(turn) * SLIME.behind };
    slime.add({ ...spot, angle: Math.PI / 2 - turn, length: SLIME.length, width: SLIME.width * (isBloated ? look.wide : 1), color: isBloated ? GOO : SLIME.color, strength: SLIME.strength, life: SLIME.life });
  }

  /** Turns to face the way the rules have it, quickly when it aims a lunge. A shove does not turn it. */
  function face(state: SlugState, seconds: number): void {
    const wanted = Math.PI / 2 - state.angle;
    if (!last) yaw = wanted;
    const rate = state.act === "windup" || state.act === "lunge" ? AIM_TURN_RATE : TURN_RATE;
    yaw += wrap(wanted - yaw) * (1 - Math.exp(-rate * seconds));
  }

  return {
    holder,
    temper,
    at: (): Point | null => last,
    sauce: (): number => sauce,
    isBloated,
    /** How brightly a bloated one is lit from within. */
    glow: (): number => glowOf(fuse, beats),
    isGone: (): boolean => dying === 0 || leaving === 0,
    leave(): void {
      leaving = SINK_SECONDS;
    },
    /** Flashes, flattens and shoves the slug away along `angle`. `strength` is about 1 for the hardest hits. */
    hit(angle: number, strength: number): void {
      flash = FLASH_SECONDS;
      jolt = Math.max(jolt, strength);
      joltAngle = angle;
      if (strength > HEAVY_HIT) flinch.reset().setEffectiveWeight(strength).play();
    },
    burp(): void {
      burp = BURP_SECONDS;
    },
    /** A hit threw it off its crop: it flies to wherever the rules put it. */
    toss(): void {
      if (last) thrown = { from: last, age: -THROW.wait };
    },
    /** A Brawler's kick throws it this far, and it splats where it lands. */
    fling(to: Point): void {
      if (last) [thrown, last] = [{ from: last, age: 0 }, to];
    },
    die(): void {
      dying = DEATH.seconds;
      walk.stop();
      bite.stop();
      flinch.stop();
    },
    update(state: SlugState, seconds: number): void {
      const meters = last ? Math.hypot(state.x - last.x, state.z - last.z) : 0;
      sauce += (Number(state.slowed && !state.stuck) - sauce) * (1 - Math.exp(-SAUCE.rate * seconds));
      strain += (Number(state.stuck === true) - strain) * (1 - Math.exp(-SAUCE.rate * seconds));
      pulling += seconds;
      fuse = state.fuse ?? 0;
      if (state.act !== act) [act, since] = [state.act, state.since];
      // Stunned, its act waits, as in the rules.
      else if (stunned === null) since += seconds;
      face(state, seconds);
      last = { x: state.x, z: state.z };
      creep(meters, seconds);
      const ease = 1 - Math.exp(-10 * seconds);
      bite.weight += (Number(act === "eat") - bite.weight) * ease;
      walk.weight = 1 - bite.weight;
      stunned = (state.staggered ?? 0) > 0 ? POISE.stagger - (state.staggered ?? 0) : null;
      const isDazed = thrown !== null && thrown.age >= THROW.seconds && act === "hurt";
      const wanted = stunned !== null ? stunnedPose(stunned) : isDazed ? dazedPose(since) : (isBloated ? bloatedPose : slugPose)(act, since, pace);
      const follow = 1 - Math.exp(-POSE_RATE * seconds);
      for (const key of POSE_KEYS) pose[key] += (wanted[key] - pose[key]) * follow;
    },
    animate(seconds: number): void {
      flash = Math.max(0, flash - seconds);
      // A dying slug is no longer stunned, whatever it was.
      const lit = stunned === null || dying !== null ? 0 : stunFlash(stunned) * STUN_FLASH.strength;
      material.emissive.copy(STUN_FLASH.color).multiplyScalar(lit).addScalar((flash / FLASH_SECONDS) * FLASH_STRENGTH);
      if (isBloated) {
        beats += beatOf(fuse) * seconds;
        crawl.ball.value = ballOf(pose.wide);
        glowing.copy(GOO).multiplyScalar(glowOf(fuse, beats) * (INNER_LIGHT.calm + (INNER_LIGHT.last - INNER_LIGHT.calm) * fuse));
        material.emissive.add(glowing);
      }
      jolt = jolt < 0.01 ? 0 : jolt * Math.exp(-KNOCKBACK_RATE * seconds);
      burp = Math.max(0, burp - seconds);
      if (thrown) thrown.age += seconds;
      // Landed, it is still the thrown one while it lies there dazed. A dead one never gets up, so it only has to be down.
      if (thrown && thrown.age >= THROW.seconds && (act !== "hurt" || dying !== null)) thrown = null;
      // One that dies in the air splats when it is down.
      if (dying !== null && !thrown) dying = Math.max(0, dying - seconds);
      if (leaving !== null) leaving = Math.max(0, leaving - seconds);
      material.color.copy(skin).lerp(SAUCE.skin, sauce);
      shape();
      mixer.update(seconds);
    },
    dispose(): void {
      // Every slug has its own bones on the graphics card. The shape is shared.
      mesh.skeleton.dispose();
      material.dispose();
    },
  };
}

type Slug = ReturnType<typeof createSlug>;

/** Tomato on the backs of slowed slugs, in one draw. */
function createSauce(models: Models) {
  const mesh = new InstancedMesh(models.prop("TomatoCap"), toonMaterial(), NIGHT_MAX_SLUGS);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const matrix = new Matrix4();
  const lying = new Matrix4().compose(new Vector3(0, SAUCE.up, -0.05), new Quaternion(), new Vector3(SAUCE.wide, SAUCE.tall, SAUCE.long));
  const shrunk = new Matrix4();
  return {
    mesh,
    put({ holder, sauce }: Slug): void {
      if (sauce() < 0.03 || mesh.count >= NIGHT_MAX_SLUGS) return;
      holder.updateMatrix();
      // The slug's own stretch is already in the size above.
      matrix.compose(holder.position, holder.quaternion, size.copy(holder.scale).divide(SHAPE));
      mesh.setMatrixAt(mesh.count, matrix.multiply(shrunk.copy(lying).scale(size.setScalar(sauce()))));
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
const size = new Vector3();
const glowing = new Color();

export function createSlugs(models: Models, slime: Decals) {
  const { slug: model } = models;
  const sauce = createSauce(models);
  const geometry = merge(skinnedIn(model.root).map((mesh) => mesh.geometry));
  const group = new Group();
  const lights = createThroatLights(GOO);
  group.add(sauce.mesh, lights.mesh);
  const alive = new Map<number, Slug>();
  // Never shown. While it is here the graphics card keeps the shader, so the first slug of a night does not stutter.
  const understudy = createSlug(model, geometry, slime, "greedy");
  understudy.holder.visible = false;
  group.add(understudy.holder);
  /** Dying, or sinking into the ground. */
  const going = new Set<Slug>();

  function remove(slug: Slug): void {
    group.remove(slug.holder);
    slug.dispose();
  }

  return {
    group,
    /** `angle` is the direction the shot was flying in. `strength` is about 1 for the hardest hits. */
    hit: (id: number, angle: number, strength: number) => alive.get(id)?.hit(angle, strength),
    /** Whoever just finished a crop at this spot looks pleased about it. */
    burp(spot: Point): void {
      for (const slug of alive.values()) {
        const at = slug.at();
        if (at && Math.hypot(at.x - spot.x, at.z - spot.z) < BURP_REACH) slug.burp();
      }
    },
    at: (id: number): Point | null => alive.get(id)?.at() ?? null,
    /** A slug thrown off its crop. One that died of the same hit is gone already and splats where it was. */
    toss: (id: number) => alive.get(id)?.toss(),
    /** Plays the death before removing it. Slugs that go without this sink into the ground, as at dawn. */
    kill(id: number, angle: number, to?: Point): void {
      const slug = alive.get(id);
      if (!slug) return;
      alive.delete(id);
      // Nothing is left of a bloated one: its burst is drawn by the effects.
      if (slug.isBloated) {
        remove(slug);
        return;
      }
      if (to) slug.fling(to);
      slug.hit(angle, 1);
      slug.die();
      going.add(slug);
    },
    /** A bloated slug burst by itself. One that was shot is gone already. */
    pop(id: number): void {
      const slug = alive.get(id);
      if (!slug) return;
      alive.delete(id);
      remove(slug);
    },
    update(states: readonly SlugState[], seconds: number): void {
      sauce.mesh.count = 0;
      lights.clear();
      for (const [id, slug] of alive) {
        if (states.some((state) => state.id === id)) continue;
        alive.delete(id);
        slug.leave();
        going.add(slug);
      }
      for (const state of states) {
        let slug = alive.get(state.id);
        if (!slug) {
          slug = createSlug(model, geometry, slime, state.temper, state.bloated);
          alive.set(state.id, slug);
          group.add(slug.holder);
        }
        slug.update(state, seconds);
        slug.animate(seconds);
        sauce.put(slug);
        if (slug.isBloated) lights.put(state, slug.glow());
      }
      for (const slug of going) {
        slug.animate(seconds);
        if (!slug.isGone()) continue;
        going.delete(slug);
        remove(slug);
      }
    },
  };
}
