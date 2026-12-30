import { expect, test } from "vitest";
import { burstAt, type CropRing, goneAt, ringsAfter } from "./cropRings";

const FRAME = 1 / 60;

/** The rings after `seconds` of the same thieves. */
function after(rings: readonly CropRing[], takings: Parameters<typeof ringsAfter>[1], seconds: number): readonly CropRing[] {
  let now = rings;
  for (let passed = 0; passed < seconds; passed += FRAME) now = ringsAfter(now, takings, FRAME);
  return now;
}

test("two thieves on two crops are two rings, each as full as its own crop is gone", () => {
  const rings = after([], [{ tile: 3, share: 0.2 }, { tile: 9, share: 0.8 }], 0.5);

  expect(rings.map(({ tile }) => tile)).toEqual([3, 9]);
  expect(rings[0]?.fill).toBeCloseTo(0.2);
  expect(rings[1]?.fill).toBeCloseTo(0.8);
  expect(rings.every(({ shown, burst }) => shown > 0.95 && burst === null)).toBe(true);
});

test("a ring fills along with the meal and never jumps", () => {
  const before = after([], [{ tile: 3, share: 0.2 }], 0.5);

  const [next] = ringsAfter(before, [{ tile: 3, share: 0.6 }], FRAME);
  const [later] = after(before, [{ tile: 3, share: 0.6 }], 0.5);

  expect(next?.fill).toBeGreaterThan(0.2);
  expect(next?.fill).toBeLessThan(0.3);
  expect(later?.fill).toBeCloseTo(0.6);
});

test("a thief that is knocked off bursts its ring, and the next thief there starts an empty one", () => {
  const eating = after([], [{ tile: 3, share: 0.7 }], 0.5);

  const burst = burstAt(eating, 3);
  const back = after(burst, [{ tile: 3, share: 0.05 }], 0.1);
  const over = after(back, [{ tile: 3, share: 0.1 }], 0.5);

  expect(burst).toEqual([{ tile: 3, fill: expect.closeTo(0.7) as number, shown: expect.any(Number) as number, burst: 0 }]);
  expect(back.map((ring) => ring.burst !== null)).toEqual([true, false]);
  expect(back[1]?.fill).toBeLessThan(0.1);
  expect(over).toHaveLength(1);
  expect(over[0]?.burst).toBeNull();
});

test("a burst is seen even when the ring had no time to show", () => {
  expect(burstAt([], 5)).toEqual([{ tile: 5, fill: 0, shown: 1, burst: 0 }]);
});

test("a thief that only flinches keeps its ring, and one that leaves loses it", () => {
  const eating = after([], [{ tile: 3, share: 0.5 }], 0.5);

  const flinched = after(eating, [], 0.15);
  const left = after(eating, [], 1.5);

  expect(flinched[0]?.shown).toBeGreaterThan(0.4);
  expect(flinched[0]?.fill).toBeCloseTo(0.5);
  expect(left).toEqual([]);
});

test("a crop that is gone takes its ring with it at once", () => {
  const eating = after([], [{ tile: 3, share: 0.98 }, { tile: 4, share: 0.3 }], 0.5);

  expect(goneAt(eating, 3).map(({ tile }) => tile)).toEqual([4]);
});
