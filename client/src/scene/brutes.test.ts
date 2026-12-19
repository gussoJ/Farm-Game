import { AnimationClip, Bone, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, type Material, MeshBasicMaterial, type Object3D, Skeleton, SkinnedMesh, Uint16BufferAttribute } from "three";
import { expect, test, vi } from "vitest";
import { type AnimatedModel, type Models, skinnedIn } from "../art/models";
import { createBrutes, throatGlow } from "./brutes";
import type { SpitterState } from "./phase2";

/** One triangle on one bone, with a throat and every animation a beetle or spitter plays. */
function aModel(): AnimatedModel {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geometry.setAttribute("_sac", new Float32BufferAttribute([0, 1, 1], 1));
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(new Array<number>(12).fill(0), 4));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const bone = new Bone();
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial());
  mesh.add(bone);
  mesh.bind(new Skeleton([bone]));
  return { root: new Group().add(mesh), clips: ["Walk", "Idle", "HitReact", "HitRecieve", "Death"].map((name) => new AnimationClip(name, 1, [])) };
}

const models = { spitter: aModel(), beetle: aModel(), ironback: aModel() } as unknown as Models;
const spitter: SpitterState = { id: 5, x: 3, z: 4, angle: 0, act: "creep", since: 0, hp: 30, maxHp: 30, poise: 10, maxPoise: 10 };
const materialsOf = (holder: Object3D | undefined): Material[] => (holder ? skinnedIn(holder).map((mesh) => mesh.material as Material) : []);
const shaderOf = (holder: Object3D | undefined) => materialsOf(holder).map((material) => material.customProgramCacheKey());

test("one spitter that is never shown has the spitters' shader from the start, and keeps it when the last spitter is gone", () => {
  const brutes = createBrutes(models);
  const [understudy, lights] = brutes.group.children;
  const freed = vi.fn();
  for (const material of materialsOf(understudy)) material.addEventListener("dispose", freed);

  brutes.update([], [spitter], 0.1);
  const shown = brutes.group.children.find((each) => each !== understudy && each !== lights);
  brutes.update([], [], 10);

  expect(understudy?.visible).toBe(false);
  expect(shaderOf(understudy)).toEqual(shaderOf(shown));
  expect(shaderOf(understudy)).toHaveLength(1);
  expect(brutes.group.children).toEqual([understudy, lights]);
  expect(freed).not.toHaveBeenCalled();
});

test("the spitter that is never shown is not on the farm: it has no place and no shadow", () => {
  const brutes = createBrutes(models);
  const shadow = vi.fn();

  brutes.update([], [], 0.1);
  brutes.eachSpitter(shadow);

  expect(shadow).not.toHaveBeenCalled();
  expect(brutes.group.children.every((each) => !each.visible || (each instanceof InstancedMesh && each.count === 0))).toBe(true);
});

test("a spitter's throat smolders between spits, so it can be found in the dark, and the windup outshines that", () => {
  const resting = [0, 0.3, 0.6, 0.9, 1.2].map((clock) => throatGlow(0, clock));

  expect(Math.min(...resting)).toBeGreaterThan(0.1);
  expect(Math.max(...resting)).toBeLessThan(0.5);
  expect(throatGlow(1, 0.3)).toBe(1);
});

test("every spitter on the farm has one pool of light on the ground below it, and none is left when they are gone", () => {
  const brutes = createBrutes(models);
  const lights = brutes.group.children[1] as InstancedMesh;

  brutes.update([], [spitter, { ...spitter, id: 6, x: -2 }], 0.1);
  const lit = lights.count;
  brutes.update([], [], 0.1);

  expect(lit).toBe(2);
  expect(lights.count).toBe(0);
});
