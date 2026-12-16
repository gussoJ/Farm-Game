import { AnimationMixer, type BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, LoopOnce, Matrix4, type MeshToonMaterial, Quaternion, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Point } from "../../../shared/state";
import { NIGHT_MAX_SLUGS } from "../../../shared/tuning";
import { type AnimatedModel, merge, type Models, skinnedIn } from "../art/models";
import { PALETTE, SLUG_COLORS, SLUG_SHAPE } from "../art/palette";
import { toonMaterial } from "../art/toon";
import type { Decals } from "./decals";

/** Roughly 1.5 m long. */
const SHAPE = new Vector3(...SLUG_SHAPE);
const TURN_RATE = 6;
const FLASH_SECONDS = 0.12;
/** White, but short of the brightness that glows. */
const FLASH_STRENGTH = 0.75;
const DEATH_SECONDS = 0.45;
/** Share of the death left when the body starts to shrink away. */
const SHRINK_SHARE = 0.45;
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
/** Slower than this it only trembles, and does not turn. In meters per second. */
const STILL_SPEED = 0.08;
/** Speed at which it crawls with all its might, in meters per second. */
const FULL_EFFORT = 0.5;
/** A slug that leaves the farm, or that the morning sends away, sinks into the ground. */
const SINK_SECONDS = 0.4;
/** A shiny trail: one drop for every so many meters, dropped behind the middle, fading over some seconds. */
const SLIME = { every: 0.28, behind: 0.5, length: 0.3, width: 0.2, strength: 0.38, life: 6, color: new Color(SLUG_COLORS.foot).lerp(new Color(PALETTE.cream), 0.55) } as const;
/** Covered in tomato: how far the skin turns red, and the size of the mess on its back. */
const SAUCE = { skin: new Color(1, 0.45, 0.4), wide: 0.74, tall: 0.72, long: 0.98, up: 0.36, rate: 9 } as const;
const PLAIN = new Color(1, 1, 1);

export interface SlugState extends Point {
  readonly id: number;
  readonly eating: boolean;
  /** Has eaten, and is on its way out. */
  readonly full: boolean;
  /** Covered in tomato. */
  readonly slowed: boolean;
}

interface Crawl {
  readonly wave: { value: number };
  readonly effort: { value: number };
}

/** Makes the lower half of the body swell and shrink in waves. All the work is on the graphics card. */
function rippling(material: MeshToonMaterial, { wave, effort }: Crawl): MeshToonMaterial {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { wave, effort });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float wave;\nuniform float effort;").replace(
      "#include <begin_vertex>",
      /* glsl */ `#include <begin_vertex>
      float low = (1.0 - smoothstep(0.2, 1.5, position.y)) * effort;
      float swell = sin(position.z * 6.5 - wave);
      transformed.x *= 1.0 + swell * 0.17 * low;
      transformed.y += (swell + 1.0) * 0.1 * low * smoothstep(0.0, 0.3, position.y);`,
    );
  };
  return material;
}

function createSlug(model: AnimatedModel, geometry: BufferGeometry, slime: Decals) {
  const root = clone(model.root);
  const parts = skinnedIn(root);
  const [first] = parts;
  if (!first) throw new Error("The slug model has no parts");
  const crawl: Crawl = { wave: { value: 0 }, effort: { value: 0 } };
  const material = rippling(toonMaterial(), crawl);
  const mesh = new SkinnedMesh(geometry, material);
  first.parent?.add(mesh);
  mesh.bind(first.skeleton, first.bindMatrix);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  for (const part of parts) part.removeFromParent();
  const holder = new Group();
  holder.add(root);
  holder.scale.copy(SHAPE);

  const mixer = new AnimationMixer(root);
  const action = (name: string) => {
    const clip = model.clips.find((each) => each.name === name);
    if (!clip) throw new Error(`The slug has no animation called ${name}`);
    return mixer.clipAction(clip);
  };
  const walk = action("Walk").play();
  const bite = action("Bite_Front").setEffectiveWeight(0).play();
  const death = action("Death").setLoop(LoopOnce, 1);
  death.clampWhenFinished = true;
  walk.timeScale = 0.8;
  let last: Point | null = null;
  let flash = 0;
  /** 1 just after a hit, fading to 0. */
  let jolt = 0;
  let joltAngle = 0;
  let burp = 0;
  /** Seconds until it is gone, once it has been killed, or once it leaves. */
  let dying: number | null = null;
  let leaving: number | null = null;
  /** How much of it is covered in tomato, from 0 to 1. */
  let sauce = 0;
  let sinceSlime = 0;

  /** Pressed flat by a hit, blown up by a meal, and gone at the end of a death. */
  function shape(): void {
    const t = (burp / BURP_SECONDS) * Math.PI;
    const full = Math.sin(t) * (0.16 + 0.1 * Math.sin(t * 2 * BURP_WOBBLES));
    const left = dying !== null ? Math.min(1, dying / DEATH_SECONDS / SHRINK_SHARE) : leaving !== null ? leaving / SINK_SECONDS : 1;
    const wide = (1 + jolt * 0.22 + full) * left;
    holder.scale.set(SHAPE.x * wide, SHAPE.y * (1 - jolt * 0.3 + full * 1.6) * left, SHAPE.z * wide);
    if (!last) return;
    const shove = jolt * KNOCKBACK;
    holder.position.set(last.x + Math.cos(joltAngle) * shove, 0.02, last.z + Math.sin(joltAngle) * shove);
  }

  /** Moves the belly and leaves slime behind, both by how far it crawled. */
  function creep(meters: number, seconds: number): void {
    const { wave, effort } = crawl;
    wave.value += meters * WAVES_PER_METER;
    const pace = seconds > 0 ? meters / seconds : 0;
    effort.value += (Math.min(1, pace / FULL_EFFORT) - effort.value) * (1 - Math.exp(-8 * seconds));
    walk.timeScale = 0.25 + 0.6 * effort.value * (1 - sauce * 0.5);
    sinceSlime += meters;
    if (sinceSlime < SLIME.every || !last) return;
    sinceSlime = 0;
    const turn = holder.rotation.y;
    const spot = { x: last.x - Math.sin(turn) * SLIME.behind, z: last.z - Math.cos(turn) * SLIME.behind };
    slime.add({ ...spot, angle: Math.PI / 2 - turn, length: SLIME.length, width: SLIME.width, color: SLIME.color, strength: SLIME.strength, life: SLIME.life });
  }

  return {
    holder,
    at: (): Point | null => last,
    sauce: (): number => sauce,
    isGone: (): boolean => dying === 0 || leaving === 0,
    leave(): void {
      leaving = SINK_SECONDS;
    },
    /** Flashes, flattens and shoves the slug away along `angle`. */
    hit(angle: number): void {
      flash = FLASH_SECONDS;
      jolt = 1;
      joltAngle = angle;
    },
    burp(): void {
      burp = BURP_SECONDS;
    },
    die(): void {
      dying = DEATH_SECONDS;
      walk.stop();
      bite.stop();
      death.reset().play();
    },
    update({ x, z, eating, slowed }: SlugState, seconds: number): void {
      const meters = last ? Math.hypot(x - last.x, z - last.z) : 0;
      sauce += (Number(slowed) - sauce) * (1 - Math.exp(-SAUCE.rate * seconds));
      if (last && meters > STILL_SPEED * seconds) {
        const wanted = Math.atan2(x - last.x, z - last.z);
        const turn = wanted - holder.rotation.y;
        holder.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-TURN_RATE * seconds));
      }
      last = { x, z };
      creep(meters, seconds);
      const ease = 1 - Math.exp(-10 * seconds);
      bite.weight += (Number(eating) - bite.weight) * ease;
      walk.weight = 1 - bite.weight;
    },
    animate(seconds: number): void {
      flash = Math.max(0, flash - seconds);
      material.emissive.setScalar((flash / FLASH_SECONDS) * FLASH_STRENGTH);
      jolt = jolt < 0.01 ? 0 : jolt * Math.exp(-KNOCKBACK_RATE * seconds);
      burp = Math.max(0, burp - seconds);
      if (dying !== null) dying = Math.max(0, dying - seconds);
      if (leaving !== null) leaving = Math.max(0, leaving - seconds);
      material.color.lerpColors(PLAIN, SAUCE.skin, sauce);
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

export function createSlugs(models: Models, slime: Decals) {
  const { slug: model } = models;
  const sauce = createSauce(models);
  const geometry = merge(skinnedIn(model.root).map((mesh) => mesh.geometry));
  const group = new Group();
  group.add(sauce.mesh);
  const alive = new Map<number, Slug>();
  // Never shown. While it is here the graphics card keeps the shader, so the first slug of a night does not stutter.
  const understudy = createSlug(model, geometry, slime);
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
    /** `angle` is the direction the shot was flying in. */
    hit: (id: number, angle: number) => alive.get(id)?.hit(angle),
    /** Whoever just finished a crop at this spot looks pleased about it. */
    burp(spot: Point): void {
      for (const slug of alive.values()) {
        const at = slug.at();
        if (at && Math.hypot(at.x - spot.x, at.z - spot.z) < BURP_REACH) slug.burp();
      }
    },
    at: (id: number): Point | null => alive.get(id)?.at() ?? null,
    /** Plays the death before removing it. Slugs that go without this sink into the ground, as at dawn. */
    kill(id: number, angle: number): void {
      const slug = alive.get(id);
      if (!slug) return;
      alive.delete(id);
      slug.hit(angle);
      slug.die();
      going.add(slug);
    },
    update(states: readonly SlugState[], seconds: number): void {
      sauce.mesh.count = 0;
      for (const [id, slug] of alive) {
        if (states.some((state) => state.id === id)) continue;
        alive.delete(id);
        slug.leave();
        going.add(slug);
      }
      for (const state of states) {
        let slug = alive.get(state.id);
        if (!slug) {
          slug = createSlug(model, geometry, slime);
          alive.set(state.id, slug);
          group.add(slug.holder);
        }
        slug.update(state, seconds);
        slug.animate(seconds);
        sauce.put(slug);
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
