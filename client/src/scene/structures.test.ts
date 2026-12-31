import { BufferGeometry, Float32BufferAttribute, type Group, InstancedMesh, Vector3 } from "three";
import { expect, test } from "vitest";
import type { Structure } from "../../../shared/state";
import { TURRET, WALL } from "../../../shared/tuning";
import type { Models } from "../art/models";
import type { Items } from "./items";
import { createShots } from "./shots";
import { createStructures } from "./structures";

/** A model that knows its name, so each pool can be found by what it draws. */
function named(name: string): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const part of ["position", "normal", "color"]) geometry.setAttribute(part, new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geometry.name = name;
  return geometry;
}
const models = { prop: named } as unknown as Models;
const items = { draw: () => undefined } as unknown as Items;
const quiet = { chewed: () => undefined, spray: () => undefined, items };
const poolsIn = (group: Group): readonly InstancedMesh[] => group.children.filter((each): each is InstancedMesh => each instanceof InstancedMesh);

/** `count` of a kind, each on a square of its own, every third square of the grid from `first` on, so no two walls join. */
const built = (kind: Structure["kind"], count: number, first: number): readonly Structure[] =>
  Array.from({ length: count }, (_, index) => ({ id: first + index, kind, square: (first + index) * 3, hp: kind === "wall" ? WALL.hp : 0, cooldown: 0 }));

test("a farm with 80 turrets, 120 sprinklers and 200 walls shows every one of them", () => {
  const structures = createStructures(models, quiet);
  const drawn = (name: string): number => poolsIn(structures.group).find((mesh) => mesh.geometry.name === name)?.count ?? 0;

  structures.update([...built("turret", 80, 0), ...built("sprinkler", 120, 80), ...built("wall", 200, 200)], [], 0, 0.016);

  expect(["TurretBase", "TurretBody", "TurretGun", "TurretHead"].map(drawn)).toEqual([80, 80, 80, 80]);
  expect(["Sprinkler", "SprinklerHead", "WallWhole"].map(drawn)).toEqual([120, 120, 200]);
  // A turret that blinks this very moment shows no eyes, and of 80 that is a few.
  expect(drawn("TurretEyes")).toBeGreaterThan(70);
});

test("80 turrets that fire in the same tick send 80 shots, and each is drawn", () => {
  const shots = createShots(models);
  const [seeds, trails] = poolsIn(shots.group);

  for (let turret = 0; turret < 80; turret += 1) shots.add("pellet", null, { x: turret, z: 0, angle: 0 }, TURRET.range, new Vector3(turret, 1, 0));
  shots.update(0.016, []);

  expect([seeds?.count, trails?.count]).toEqual([80, 80]);
});

test("a shot that still flies keeps flying when the pool it is in grows", () => {
  const shots = createShots(models);
  const [seeds] = poolsIn(shots.group);

  for (let turret = 0; turret < 300; turret += 1) {
    shots.add("pellet", null, { x: turret, z: 0, angle: 0 }, TURRET.range, new Vector3(turret, 1, 0));
    if (turret % 50 === 0) shots.update(0.001, []);
  }
  shots.update(0.001, []);

  expect(seeds?.count).toBe(300);
});
