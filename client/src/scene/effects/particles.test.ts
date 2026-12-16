import { BoxGeometry, Color, Matrix4, MeshBasicMaterial, Vector3 } from "three";
import { expect, test } from "vitest";
import { type Burst, createParticles } from "./particles";

const CAPACITY = 20;
const DIRT: Burst = { colors: [new Color(0xffffff)], count: 8, from: 0.1, out: 1, up: 2, size: 0.1, life: 0.5, gravity: 9, kind: "lump" };
const create = () => createParticles(new BoxGeometry(), new MeshBasicMaterial(), CAPACITY);

test("a burst appears at once and is gone when its life is over", () => {
  const particles = create();

  particles.emit(DIRT, new Vector3(1, 0.1, 2));
  particles.update(0.01);
  const early = particles.mesh.count;
  particles.update(2);

  expect(early).toBe(DIRT.count);
  expect(particles.mesh.count).toBe(0);
});

test("the pool never grows, however many bursts there are", () => {
  const particles = create();

  for (let index = 0; index < 50; index += 1) particles.emit(DIRT, new Vector3());
  particles.update(0.01);

  expect(particles.mesh.count).toBeLessThanOrEqual(CAPACITY);
});

test("pieces bounce on the ground instead of falling through it", () => {
  const particles = create();
  const matrix = new Matrix4();
  const at = new Vector3();

  particles.emit({ ...DIRT, life: 5 }, new Vector3(0, 0.1, 0));
  for (let frame = 0; frame < 60; frame += 1) particles.update(1 / 60);

  for (let index = 0; index < particles.mesh.count; index += 1) {
    particles.mesh.getMatrixAt(index, matrix);
    expect(at.setFromMatrixPosition(matrix).y).toBeGreaterThan(0);
  }
});

test("nothing moves during a hit-stop", () => {
  const particles = create();
  const before = new Matrix4();
  const after = new Matrix4();
  particles.emit(DIRT, new Vector3(0, 1, 0));
  particles.update(0.05);
  particles.mesh.getMatrixAt(0, before);

  particles.update(0);
  particles.mesh.getMatrixAt(0, after);

  expect(after.elements).toEqual(before.elements);
});
