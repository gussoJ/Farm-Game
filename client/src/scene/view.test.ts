import { describe, expect, test } from "vitest";
import { FENCE_LINE, HOME_ONLY } from "../../../shared/world";
import { cameraGoal, zoomFor } from "./view";

const HERE = { x: 2, z: 1 };

describe("the camera", () => {
  test("pulls back 10% at night", () => {
    expect(zoomFor("night", HERE, null) / zoomFor("day", HERE, null)).toBeCloseTo(1.1);
  });

  test("pulls back up to 15% more as the partner gets 10 to 20 meters away, and no further", () => {
    const near = zoomFor("day", HERE, { x: 9, z: 1 });
    const half = zoomFor("day", HERE, { x: 17, z: 1 });
    const far = zoomFor("day", HERE, { x: 40, z: 1 });
    expect(near).toBe(1);
    expect(half).toBeCloseTo(1.075);
    expect(far).toBeCloseTo(1.15);
  });

  test("looks a little ahead of the player, so the player stands above the middle of the screen", () => {
    const { focus } = cameraGoal("day", HERE, null, null);
    expect(focus.x).toBe(HERE.x);
    expect(focus.z).toBeGreaterThan(HERE.z + 0.3);
  });

  test("leans toward the pointer, but only so far", () => {
    const toward = cameraGoal("day", HERE, { x: 6, z: 1 }, null).focus;
    const farAway = cameraGoal("day", HERE, { x: 102, z: 1 }, null).focus;
    expect(toward.x).toBeGreaterThan(HERE.x);
    expect(farAway.x - HERE.x).toBeCloseTo(3);
  });

  test("never centers far beyond the fence", () => {
    const { focus } = cameraGoal("night", { x: 18, z: 15 }, { x: 60, z: 60 }, null);
    expect(focus.x).toBeLessThanOrEqual(FENCE_LINE.east + 4);
    expect(focus.z).toBeLessThanOrEqual(FENCE_LINE.south + 5);
  });

  test("follows the fence out over land that was bought, and only that land", () => {
    const eastOwned = { ...HOME_ONLY, east: true };
    const far = { x: 30, z: 0 };
    expect(cameraGoal("day", far, null, null, eastOwned).focus.x).toBeGreaterThan(FENCE_LINE.east + 4);
    expect(cameraGoal("day", far, null, null, eastOwned).focus.x).toBeLessThanOrEqual(28.7 + 4);
    expect(cameraGoal("day", { x: -30, z: 0 }, null, null, eastOwned).focus.x).toBe(FENCE_LINE.west - 4);
    expect(cameraGoal("day", { x: 0, z: -30 }, null, null, { ...HOME_ONLY, north: true }).focus.z).toBe(-24.7 - 3);
  });
});
