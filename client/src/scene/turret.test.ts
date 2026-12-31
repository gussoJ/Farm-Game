import { describe, expect, test } from "vitest";
import { BOLT_THROWER, TURRET } from "../../../shared/tuning";
import { targetOf } from "./turret";

const post = { x: 0, z: 0 };

describe("targetOf", () => {
  test("picks the nearest slug, as the rules do", () => {
    expect(targetOf(post, [{ x: 5, z: 0 }, { x: 0, z: -2 }])).toEqual({ x: 0, z: -2 });
  });

  test("sees nothing beyond its range", () => {
    expect(targetOf(post, [{ x: TURRET.range + 0.1, z: 0 }])).toBeNull();
  });
});

describe("what a bolt thrower turns to", () => {
  test("is the nearest beetle or spitter within its own, longer reach", () => {
    const far = { x: TURRET.range + 3, z: 0 };

    expect(targetOf(post, [far], BOLT_THROWER.range)).toEqual(far);
    expect(targetOf(post, [{ x: BOLT_THROWER.range + 0.1, z: 0 }], BOLT_THROWER.range)).toBeNull();
  });
});
