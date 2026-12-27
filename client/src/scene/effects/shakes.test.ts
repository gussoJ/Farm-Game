import { expect, test } from "vitest";
import { createShake } from "./feel";
import { felt, NEARBY, SHAKES } from "./shakes";

const FRAME = 1 / 60;

/** How far the view moves, sideways and up, over `seconds` of a shake. */
function travel(shake: ReturnType<typeof createShake>, seconds: number): { readonly x: number; readonly y: number } {
  let [x, y] = [0, 0];
  for (let passed = 0; passed < seconds; passed += FRAME) {
    shake.update(FRAME);
    x = Math.max(x, Math.abs(shake.offset().x));
    y = Math.max(y, Math.abs(shake.offset().y));
  }
  return { x, y };
}
const reach = ({ x, y }: { readonly x: number; readonly y: number }): number => Math.hypot(x, y);

test("the blunderbuss, a burst, a slam and a hit each shake with their own strength and for their own time", () => {
  const all = Object.values(SHAKES);

  expect(new Set(all.map(({ strength }) => strength)).size).toBe(all.length);
  expect(new Set(all.map(({ seconds }) => seconds)).size).toBe(all.length);
  expect(Math.max(...all.map(({ strength }) => strength))).toBe(SHAKES.blunderbuss.strength);
});

test("a hit is over while a burst still rolls", () => {
  const hit = createShake(() => true);
  const burst = createShake(() => true);
  hit.add(SHAKES.hurt);
  burst.add(SHAKES.burst);
  travel(hit, 0.3);
  travel(burst, 0.3);

  expect(reach(travel(hit, 0.2))).toBe(0);
  expect(reach(travel(burst, 0.2))).toBeGreaterThan(0.001);
});

test("a slam moves the view up and down only, and a hit mostly sideways", () => {
  const slam = createShake(() => true);
  const hit = createShake(() => true);
  slam.add(SHAKES.slam);
  hit.add(SHAKES.hurt);

  const slammed = travel(slam, 1);
  const struck = travel(hit, 1);

  expect(slammed.x).toBeCloseTo(0);
  expect(slammed.y).toBeGreaterThan(0.02);
  expect(struck.x).toBeGreaterThan(struck.y * 3);
});

test("a weaker shake does not cut a stronger one short", () => {
  const alone = createShake(() => true);
  const both = createShake(() => true);
  alone.add(SHAKES.blunderbuss);
  both.add(SHAKES.blunderbuss);

  both.add(SHAKES.hurt);

  expect(reach(travel(both, 1))).toBeCloseTo(reach(travel(alone, 1)));
});

test("a burst or a slam close by shakes in full, further off less, and far away not at all", () => {
  expect(felt(SHAKES.burst, 0)).toEqual(SHAKES.burst);
  expect(felt(SHAKES.burst, NEARBY.full)).toEqual(SHAKES.burst);
  expect(felt(SHAKES.slam, (NEARBY.full + NEARBY.none) / 2).strength).toBeCloseTo(SHAKES.slam.strength / 2);
  expect(felt(SHAKES.slam, NEARBY.none).strength).toBe(0);
  expect(felt(SHAKES.slam, NEARBY.none * 3).strength).toBe(0);
});

test("a shake too far away to be felt moves nothing", () => {
  const shake = createShake(() => true);

  shake.add(felt(SHAKES.burst, NEARBY.none));

  expect(reach(travel(shake, 1))).toBe(0);
});
