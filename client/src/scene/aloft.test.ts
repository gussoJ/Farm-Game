import { expect, test } from "vitest";
import { createAloft } from "./aloft";
import { THROW } from "./slugPose";

test("a thrown thief is in the air until the picture of its throw has landed", () => {
  const aloft = createAloft();
  aloft.toss(7);

  aloft.update(THROW.wait + THROW.seconds - 0.01);
  expect([aloft.has(7), aloft.has(8)]).toEqual([true, false]);

  aloft.update(0.02);
  expect(aloft.has(7)).toBe(false);
});
