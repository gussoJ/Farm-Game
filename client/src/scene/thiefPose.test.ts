import { expect, test } from "vitest";
import { HARVESTER } from "../../../shared/tuning";
import { thiefPose } from "./thiefPose";

test("a harvester pest bounds along while it runs, and lies flat on the ground in no other act", () => {
  const strides = Array.from({ length: 40 }, (_, step) => thiefPose("run", 1, 1, step / 40));

  expect(Math.max(...strides.map(({ lift }) => lift))).toBeGreaterThan(0.08);
  expect(Math.min(...strides.map(({ lift }) => lift))).toBeGreaterThanOrEqual(0);
  expect(thiefPose("run", 1, 0, 0.3).lift).toBe(0);
});

test("it digs in head down at a crop, and pulls harder the nearer the crop is to coming out", () => {
  const early = thiefPose("take", 0.3, 0, 0);
  const late = thiefPose("take", HARVESTER.takeSeconds * 0.95, 0, 0);

  expect(early.pitch).toBeGreaterThan(0.1);
  expect(late.shiver).toBeGreaterThan(early.shiver);
});

test("waiting in the trees it looks about, stunned it lies on its side, and dazed it shakes its head", () => {
  const looks = Array.from({ length: 30 }, (_, step) => thiefPose("run", -2, 0, step / 10).look);

  expect(Math.max(...looks) - Math.min(...looks)).toBeGreaterThan(0.6);
  expect(thiefPose("staggered", 1, 0, 0).tip).toBe(1);
  expect(thiefPose("hurt", 0.6, 0, 0).tall).toBeLessThan(0.9);
  expect(thiefPose("hurt", 0.6, 0, 0).tip).toBe(0);
});
