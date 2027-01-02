import { expect, test, vi } from "vitest";
import { MUSHROOMS } from "../../../shared/tuning";
import { createTosses } from "./tosses";

const FROM = { x: 0, z: 0 };
const TO = { x: 4, z: 0 };

test("a thrown mushroom goes up out of the hand and comes down where it will lie, and says so once", () => {
  const landed = vi.fn();
  const tosses = createTosses(landed);
  tosses.add(FROM, TO);
  const start = tosses.aloft(TO);
  tosses.update(MUSHROOMS.seconds / 2);
  const half = tosses.aloft(TO);

  expect(start).toMatchObject({ x: 0, z: 0 });
  expect(half?.x).toBeCloseTo(2);
  expect(half?.up).toBeGreaterThan(start?.up ?? 9);

  tosses.update(MUSHROOMS.seconds);
  tosses.update(MUSHROOMS.seconds);
  expect(tosses.aloft(TO)).toBeNull();
  expect(landed).toHaveBeenCalledExactlyOnceWith(TO);
});

test("only the one that was thrown is in the air", () => {
  const tosses = createTosses(() => undefined);
  tosses.add(FROM, TO);

  expect(tosses.aloft({ x: 4.5, z: 0 })).toBeNull();
});
