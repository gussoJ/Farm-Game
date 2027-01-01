import { Vector3 } from "three";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createNumbers } from "./numbers";

beforeEach(() => {
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }), fonts: { load: () => Promise.resolve([]) } });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const CROP = new Vector3(2, 1, 3);
const LANDED = new Vector3(8, 1, 3);
const drawnAt = ({ mesh }: ReturnType<typeof createNumbers>) => (mesh.geometry.instanceCount === 0 ? null : Math.round((mesh.geometry.getAttribute("spot").getX(0))));

test("the number of a thief in the air comes up where it lands, not at the crop it was thrown off", () => {
  let inTheAir = true;
  const numbers = createNumbers((pest) => (pest === 7 && inTheAir ? LANDED : null));
  numbers.add(5, CROP, false, 1, 7);
  numbers.add(5, CROP, false, 1, 8);

  numbers.update(0.3);
  expect([numbers.mesh.geometry.instanceCount, drawnAt(numbers)]).toEqual([1, CROP.x]);

  inTheAir = false;
  numbers.update(0.5);
  expect([numbers.mesh.geometry.instanceCount, drawnAt(numbers)]).toEqual([1, LANDED.x]);
});

test("a number already up stays where it is when its pest is thrown", () => {
  let inTheAir = false;
  const numbers = createNumbers(() => (inTheAir ? LANDED : null));
  numbers.add(5, CROP, false, 1, 7);
  numbers.update(0.1);

  inTheAir = true;
  numbers.update(0.1);
  expect(drawnAt(numbers)).toBe(CROP.x);
});

test("the cross of two weapons stays on its pest, wherever that is thrown, and lasts long enough to be read", () => {
  let pest: { x: number; z: number } | null = { x: 2, z: 3 };
  const numbers = createNumbers(() => null, (id) => (id === 7 ? pest : null));
  numbers.cross(CROP, 7);

  numbers.update(0.1);
  expect([numbers.mesh.geometry.instanceCount, drawnAt(numbers)]).toEqual([1, 2]);

  pest = { x: 6, z: 3 };
  numbers.update(0.1);
  expect(drawnAt(numbers)).toBe(6);

  // Killed by it: the cross stays where it last was.
  pest = null;
  numbers.update(0.4);
  expect([numbers.mesh.geometry.instanceCount, drawnAt(numbers)]).toEqual([1, 6]);
  numbers.update(0.3);
  expect(numbers.mesh.geometry.instanceCount).toBe(0);
});

test("80 turrets that hit in the same moment show 80 numbers, and none takes the place of one still up", () => {
  const numbers = createNumbers(() => null);

  for (let hit = 0; hit < 80; hit += 1) numbers.add(6, CROP, false);
  numbers.update(0.1);

  expect(numbers.mesh.geometry.instanceCount).toBe(80);
});
