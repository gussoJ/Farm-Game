import { BufferGeometry, Float32BufferAttribute, type Group, InstancedMesh, Matrix4, Vector3 } from "three";
import { expect, test } from "vitest";
import type { Structure } from "../../../shared/state";
import { BOLT_THROWER, MORTAR_TURRET, SPITTER, TURRET, WALL } from "../../../shared/tuning";
import type { TurretMake } from "../../../shared/turrets";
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

/** `count` turrets of a make, on squares of their own. */
const made = (make: Exclude<TurretMake, "scarecrow">, count: number, first: number): readonly Structure[] => built("turret", count, first).map((each) => ({ ...each, make }));

test("a farm with 80 of each make of turret shows every one of them, each make on the base they share", () => {
  const structures = createStructures(models, quiet);
  const drawn = (name: string): number => poolsIn(structures.group).find((mesh) => mesh.geometry.name === name)?.count ?? 0;

  structures.update([...built("turret", 80, 0), ...made("mortar", 80, 80), ...made("bolt", 80, 160), ...made("rattle", 80, 240)], [], 0, 0.016);

  expect(["TurretMortar", "TurretBolt", "TurretRattle"].map(drawn)).toEqual([80, 80, 80]);
  expect(["TurretBase", "TurretBody", "TurretGun", "TurretHead"].map(drawn)).toEqual([320, 80, 80, 80]);
});

test("the three new makes cost three draws more, one each and none while a farm has none: under the seven the plan gives them", () => {
  const structures = createStructures(models, quiet);
  const draws = (): number => poolsIn(structures.group).filter((mesh) => mesh.count > 0).length;

  structures.update(built("turret", 4, 0), [], 0, 0.016);
  const before = draws();
  structures.update([...built("turret", 4, 0), ...made("mortar", 30, 80), ...made("bolt", 30, 160), ...made("rattle", 30, 240)], [], 0, 0.016);

  expect(draws() - before).toBe(3);
});

test("a turret that was stopped hangs forward under the slime for as long as the rules stop it, and then stands up again", () => {
  const goo: Matrix4[] = [];
  const structures = createStructures(models, { ...quiet, items: { draw: (kind: string, at: Matrix4) => kind === "GlueGoo" && goo.push(at.clone()) } as unknown as Items });
  const body = (): Matrix4 => {
    const mesh = poolsIn(structures.group).find(({ geometry }) => geometry.name === "TurretMortar");
    const at = new Matrix4();
    mesh?.getMatrixAt(0, at);
    return at;
  };
  /** How far the model leans from upright, in radians. */
  const lean = (): number => new Vector3(0, 1, 0).transformDirection(body()).angleTo(new Vector3(0, 1, 0));
  const turrets = made("mortar", 1, 0);
  const run = (seconds: number): void => {
    for (let passed = 0; passed < seconds; passed += 0.05) structures.update(turrets, [], 0, 0.05);
  };

  run(1);
  expect(lean()).toBeLessThan(0.05);
  expect(goo).toEqual([]);

  structures.turret(0)?.jam();
  run(1);
  expect(lean()).toBeGreaterThan(0.25);
  expect(goo.length).toBeGreaterThan(0);

  run(SPITTER.jamSeconds);
  goo.length = 0;
  run(0.5);
  expect(lean()).toBeLessThan(0.05);
  expect(goo).toEqual([]);

  // Stopped by a beetle's blow, it hangs the same, with no slime on it.
  structures.turret(0)?.jam(false);
  run(1);
  expect(lean()).toBeGreaterThan(0.25);
  expect(goo).toEqual([]);
});

test("a turret already stopped when this player joins hangs until the rules let it go, and one only between two shots stands", () => {
  const leanOf = (cooldown: number, seconds: number): number => {
    const structures = createStructures(models, quiet);
    const turrets = made("bolt", 1, 0).map((each) => ({ ...each, cooldown }));
    for (let passed = 0; passed < seconds; passed += 0.05) structures.update(turrets, [], 0, 0.05);
    const at = new Matrix4();
    poolsIn(structures.group).find(({ geometry }) => geometry.name === "TurretBolt")?.getMatrixAt(0, at);
    return new Vector3(0, 1, 0).transformDirection(at).angleTo(new Vector3(0, 1, 0));
  };

  expect(leanOf(2.8, 1)).toBeGreaterThan(0.25);
  expect(leanOf(2.8, 4)).toBeLessThan(0.05);
  expect(leanOf(1.2, 1)).toBeLessThan(0.05);
});

test("each new make has one lit part, out while it is stopped, in the draw the scarecrows' eyes have already", () => {
  const structures = createStructures(models, quiet);
  const turrets = [...made("mortar", 1, 0), ...made("bolt", 1, 1), ...made("rattle", 1, 2)];
  const lit = (): number => poolsIn(structures.group).find(({ geometry }) => geometry.name === "TurretEyes")?.count ?? 0;

  structures.update(turrets, [], 1, 0.05);
  expect(lit()).toBe(3);

  structures.turret(1)?.jam();
  for (let passed = 0; passed < 1; passed += 0.05) structures.update(turrets, [], 1, 0.05);
  expect(lit()).toBe(2);
});

test("sprinklers cast no shadow: a farm may own over a hundred, and each would be drawn twice", () => {
  const shadows = (name: string) => poolsIn(createStructures(models, quiet).group).find(({ geometry }) => geometry.name === name)?.castShadow;

  expect(["Sprinkler", "SprinklerHead", "TurretBase", "WallWhole"].map(shadows)).toEqual([false, false, true, true]);
});

test("a rattle that claps whirls round its post, twice and quickly, and comes to rest pointing at the crow it turned", () => {
  const structures = createStructures(models, quiet);
  const turrets = made("rattle", 1, 0);
  const pointing = (): number => {
    const mesh = poolsIn(structures.group).find(({ geometry }) => geometry.name === "TurretRattle");
    const at = new Matrix4();
    mesh?.getMatrixAt(0, at);
    const ahead = new Vector3(0, 0, 1).transformDirection(at);
    return Math.atan2(ahead.z, ahead.x);
  };
  structures.update(turrets, [], 0, 0.016);

  structures.turret(0)?.shoot(0);
  let turned = 0;
  let before = pointing();
  for (let passed = 0; passed < 0.6; passed += 0.01) {
    structures.update(turrets, [], 0, 0.01);
    const now = pointing();
    turned += Math.abs(Math.atan2(Math.sin(now - before), Math.cos(now - before)));
    before = now;
  }

  expect(turned).toBeGreaterThan(Math.PI * 3.5);
  // Along +x, where the crow was: the rules' angle 0.
  expect(Math.abs(pointing())).toBeLessThan(0.2);
});

test("a mortar turret's shell and a bolt thrower's bolt fly as the players' do: 80 of each fired in one tick are 80 tomatoes and 80 carrots", () => {
  const shots = createShots(models);
  const drawn = (name: string): number => poolsIn(shots.group).find((mesh) => mesh.geometry.name === name)?.count ?? 0;

  for (let turret = 0; turret < 80; turret += 1) {
    shots.add("tomato", null, { x: turret, z: 0, angle: 0 }, MORTAR_TURRET.range, new Vector3(turret, 1.8, 0), true);
    shots.add("bolt", null, { x: turret, z: 9, angle: 0 }, BOLT_THROWER.range, new Vector3(turret, 1.4, 9), true);
  }
  shots.update(0.016, []);

  expect([drawn("TomatoShot"), drawn("CarrotBolt")]).toEqual([80, 80]);
});

test("a bolt thrower's bolt keeps low under a crow in its way, since it cannot hit one; a player's rises to it", () => {
  const crow = { x: 4, z: 0, height: 5 };
  const heightOf = (fromTurret: boolean): number => {
    const shots = createShots(models);
    const bolts = poolsIn(shots.group).find((mesh) => mesh.geometry.name === "CarrotBolt");
    shots.add("bolt", fromTurret ? null : 0, { x: 0, z: 0, angle: 0 }, BOLT_THROWER.range, new Vector3(0, 0.6, 0), fromTurret);
    for (let step = 0; step < 4; step += 1) shots.update(0.03, [crow]);
    const at = new Matrix4();
    bolts?.getMatrixAt(0, at);
    return new Vector3().setFromMatrixPosition(at).y;
  };

  expect(heightOf(true)).toBeLessThan(1);
  expect(heightOf(false)).toBeGreaterThan(2);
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
