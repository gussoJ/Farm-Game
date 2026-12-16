import { AnimationMixer, Color, Group, LoopOnce, SkinnedMesh, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Point } from "../../../shared/state";
import { type AnimatedModel, merge, skinnedIn } from "../art/models";
import { SLUG_COLOR } from "../art/palette";
import { toonMaterial } from "../art/toon";

/** The blob, pulled long and pressed low until it reads as a slug. Roughly 1.3 m long. */
const SHAPE = new Vector3(0.42, 0.34, 0.72);
const TURN_RATE = 6;
const FLASH_SECONDS = 0.12;
const DEATH_SECONDS = 0.45;

export interface SlugState extends Point {
  readonly id: number;
  readonly eating: boolean;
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

function createSlug(model: AnimatedModel) {
  const root = clone(model.root);
  const parts = skinnedIn(root);
  const [first] = parts;
  if (!first) throw new Error("The slug model has no parts");
  const material = toonMaterial();
  const mesh = new SkinnedMesh(merge(parts.map((part) => part.geometry)), material);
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

  return {
    holder,
    flash: (): void => {
      flash = FLASH_SECONDS;
    },
    die(): void {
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
      holder.position.set(x, 0.02, z);
      const ease = 1 - Math.exp(-10 * seconds);
      bite.weight += (Number(eating) - bite.weight) * ease;
      walk.weight = 1 - bite.weight;
    },
    animate(seconds: number): void {
      flash = Math.max(0, flash - seconds);
      material.emissive.setScalar(flash / FLASH_SECONDS);
      mixer.update(seconds);
    },
    dispose(): void {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

type Slug = ReturnType<typeof createSlug>;

export function createSlugs(model: AnimatedModel) {
  for (const mesh of skinnedIn(model.root)) recolor(mesh.geometry);
  const group = new Group();
  const alive = new Map<number, Slug>();
  const dying = new Map<Slug, number>();

  function remove(slug: Slug): void {
    group.remove(slug.holder);
    slug.dispose();
  }

  return {
    group,
    hit: (id: number) => alive.get(id)?.flash(),
    /** Plays the death before removing it. Slugs that leave without this simply vanish, as at dawn. */
    kill(id: number): void {
      const slug = alive.get(id);
      if (!slug) return;
      alive.delete(id);
      slug.flash();
      slug.die();
      dying.set(slug, DEATH_SECONDS);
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
          slug = createSlug(model);
          alive.set(state.id, slug);
          group.add(slug.holder);
        }
        slug.update(state, seconds);
        slug.animate(seconds);
      }
      for (const [slug, left] of dying) {
        slug.animate(seconds);
        if (left > seconds) {
          dying.set(slug, left - seconds);
          continue;
        }
        dying.delete(slug);
        remove(slug);
      }
    },
  };
}
