import { AnimationMixer, type BufferGeometry, Color, Group, LoopOnce, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Point } from "../../../shared/state";
import { type AnimatedModel, merge, skinnedIn } from "../art/models";
import { SLUG_COLOR } from "../art/palette";
import { toonMaterial } from "../art/toon";

/** The blob, pulled long and pressed low until it reads as a slug. Roughly 1.3 m long. */
const SHAPE = new Vector3(0.42, 0.34, 0.72);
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

export interface SlugState extends Point {
  readonly id: number;
  readonly eating: boolean;
  /** Has eaten, and is on its way out. */
  readonly full: boolean;
  /** Covered in tomato. */
  readonly slowed: boolean;
}

/** Swaps the original pink for the slug color, and leaves the whites and pupils of the eyes alone. */
function recolor(geometry: SkinnedMesh["geometry"]): void {
  const colors = geometry.getAttribute("color");
  const body = new Color(SLUG_COLOR);
  const color = new Color();
  const look = { h: 0, s: 0, l: 0 };
  for (let index = 0; index < colors.count; index += 1) {
    color.fromBufferAttribute(colors, index).getHSL(look);
    if (look.s < 0.2) continue;
    // Keeps the darker stripes darker.
    color.copy(body).multiplyScalar(look.l < 0.12 ? 0.45 : 1);
    colors.setXYZ(index, color.r, color.g, color.b);
  }
}

function createSlug(model: AnimatedModel, geometry: BufferGeometry) {
  const root = clone(model.root);
  const parts = skinnedIn(root);
  const [first] = parts;
  if (!first) throw new Error("The slug model has no parts");
  const material = toonMaterial();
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
  /** Seconds until it is gone, once it has been killed. */
  let dying: number | null = null;

  /** Pressed flat by a hit, blown up by a meal, and gone at the end of a death. */
  function shape(): void {
    const t = (burp / BURP_SECONDS) * Math.PI;
    const full = Math.sin(t) * (0.16 + 0.1 * Math.sin(t * 2 * BURP_WOBBLES));
    const left = dying === null ? 1 : Math.min(1, dying / DEATH_SECONDS / SHRINK_SHARE);
    const wide = (1 + jolt * 0.22 + full) * left;
    holder.scale.set(SHAPE.x * wide, SHAPE.y * (1 - jolt * 0.3 + full * 1.6) * left, SHAPE.z * wide);
    if (!last) return;
    const shove = jolt * KNOCKBACK;
    holder.position.set(last.x + Math.cos(joltAngle) * shove, 0.02, last.z + Math.sin(joltAngle) * shove);
  }

  return {
    holder,
    at: (): Point | null => last,
    isGone: (): boolean => dying === 0,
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
    update({ x, z, eating }: SlugState, seconds: number): void {
      if (last && Math.hypot(x - last.x, z - last.z) > 0.002) {
        const wanted = Math.atan2(x - last.x, z - last.z);
        const turn = wanted - holder.rotation.y;
        holder.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-TURN_RATE * seconds));
      }
      last = { x, z };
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

export function createSlugs(model: AnimatedModel) {
  const originals = skinnedIn(model.root).map((mesh) => mesh.geometry);
  for (const each of originals) recolor(each);
  const geometry = merge(originals);
  const group = new Group();
  const alive = new Map<number, Slug>();
  const dying = new Set<Slug>();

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
    /** Plays the death before removing it. Slugs that leave without this simply vanish, as at dawn. */
    kill(id: number, angle: number): void {
      const slug = alive.get(id);
      if (!slug) return;
      alive.delete(id);
      slug.hit(angle);
      slug.die();
      dying.add(slug);
    },
    update(states: readonly SlugState[], seconds: number): void {
      const present = new Set(states.map((state) => state.id));
      for (const [id, slug] of alive) {
        if (present.has(id)) continue;
        alive.delete(id);
        remove(slug);
      }
      for (const state of states) {
        let slug = alive.get(state.id);
        if (!slug) {
          slug = createSlug(model, geometry);
          alive.set(state.id, slug);
          group.add(slug.holder);
        }
        slug.update(state, seconds);
        slug.animate(seconds);
      }
      for (const slug of dying) {
        slug.animate(seconds);
        if (!slug.isGone()) continue;
        dying.delete(slug);
        remove(slug);
      }
    },
  };
}
