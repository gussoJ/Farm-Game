import { PerspectiveCamera, Raycaster, Vector2 } from "three";
import { expect, test } from "vitest";
import { createHitStop, createPain, createShake, drawNudged, popScale } from "./feel";

const FRAME = 1 / 60;

/** The furthest the view moves while a shake plays out. */
function reach(shake: ReturnType<typeof createShake>, seconds: number): number {
  let furthest = 0;
  for (let passed = 0; passed < seconds; passed += FRAME) {
    shake.update(FRAME);
    const { x, y } = shake.offset();
    furthest = Math.max(furthest, Math.hypot(x, y));
  }
  return furthest;
}

test("a shake moves the view a little and then settles completely", () => {
  const shake = createShake(() => true);

  shake.add(1);

  expect(reach(shake, 0.2)).toBeGreaterThan(0.01);
  expect(reach(shake, 2)).toBeLessThan(0.2);
  expect(shake.offset()).toEqual({ x: 0, y: 0 });
});

test("many shakes at once are no bigger than one full shake", () => {
  const one = createShake(() => true);
  const many = createShake(() => true);

  one.add(1);
  for (let index = 0; index < 50; index += 1) many.add(1);

  expect(reach(many, 1)).toBeCloseTo(reach(one, 1));
});

test("switching shake off stops one that is already playing", () => {
  let on = true;
  const shake = createShake(() => on);
  shake.add(1);
  shake.update(FRAME);

  on = false;
  shake.update(FRAME);

  expect(shake.offset()).toEqual({ x: 0, y: 0 });
});

test("a hit-stop holds time back briefly, then lets all of it through again", () => {
  const stop = createHitStop(() => true);

  stop.start();
  const passed = Array.from({ length: 12 }, () => stop.pass(FRAME));

  expect(passed[0]).toBe(0);
  expect(passed.at(-1)).toBe(FRAME);
  expect(12 * FRAME - passed.reduce((sum, each) => sum + each, 0)).toBeLessThan(0.08);
});

test("kills on the same frame do not add up to a long freeze", () => {
  const stop = createHitStop(() => true);

  for (let index = 0; index < 10; index += 1) stop.start();

  expect(stop.pass(0.1)).toBeGreaterThan(0);
});

test("no time is held back for people who prefer reduced motion", () => {
  const stop = createHitStop(() => false);

  stop.start();

  expect(stop.pass(FRAME)).toBe(FRAME);
});

test("health that drains steadily is felt as separate blows, and healing is not felt at all", () => {
  const pain = createPain();
  const felt = (from: number, perFrame: number) =>
    Array.from({ length: 60 }, (_, frame) => pain(from + frame * perFrame, FRAME)).filter(Boolean).length;

  const draining = felt(100, -0.2);
  const healing = felt(50, 0.5);

  expect(draining).toBeGreaterThan(1);
  expect(draining).toBeLessThan(5);
  expect(healing).toBe(0);
});

test("a pop overshoots, squashes and settles at its real size", () => {
  const heights = Array.from({ length: 60 }, (_, frame) => popScale(frame * FRAME).tall);

  expect(heights[0]).toBeLessThan(0.5);
  expect(Math.max(...heights)).toBeGreaterThan(1.1);
  expect(popScale(5)).toEqual({ wide: 1, tall: 1 });
});

test("the aim does not move while the view shakes", () => {
  const camera = new PerspectiveCamera(45, 16 / 9, 1, 90);
  camera.position.set(3, 10.7, 9);
  camera.lookAt(3, 0, 0);
  camera.updateMatrixWorld();
  const raycaster = new Raycaster();
  const pointed = () => {
    raycaster.setFromCamera(new Vector2(0.4, -0.3), camera);
    return [...raycaster.ray.origin.toArray(), ...raycaster.ray.direction.toArray()];
  };
  const before = pointed();
  let drawnFrom = 0;

  drawNudged(camera, { x: 0.1, y: -0.05 }, () => {
    drawnFrom = camera.position.x;
  });

  expect(drawnFrom).toBeCloseTo(3.1);
  expect(pointed()).toEqual(before);
});
