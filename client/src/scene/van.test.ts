import { describe, expect, test } from "vitest";
import { DUSK_SECONDS, FARM_HALF_SIZE, NIGHT_SECONDS, PLAYER_RADIUS, VAN_ARRIVES, DAY_SECONDS } from "../../../shared/tuning";
import { fenceFor, landKey, type Owned } from "../../../shared/world";
import { distanceToRoad, PARKED_AT, roadAt } from "./road";
import { FENCE_LINE, isGateway, woods } from "./scenery";
import { DRIVE_SECONDS, LOAD_SECONDS, timeOfDay, VAN_SIZE, vanAt } from "./van";

const LEAVES = DAY_SECONDS + LOAD_SECONDS;

/** The four corners of the van at a share of the road. */
function corners(share: number) {
  const { x, z, heading } = roadAt(share);
  const ahead = { x: Math.sin(heading), z: Math.cos(heading) };
  return [-1, 1].flatMap((front) =>
    [-1, 1].map((side) => ({
      x: x + (ahead.x * front * VAN_SIZE.length) / 2 + (ahead.z * side * VAN_SIZE.width) / 2,
      z: z + (ahead.z * front * VAN_SIZE.length) / 2 - (ahead.x * side * VAN_SIZE.width) / 2,
    })),
  );
}

const everywhere = Array.from({ length: 401 }, (_, step) => step / 400);

describe("the van's day", () => {
  test("is nowhere before it sets off, and in the morning", () => {
    expect(vanAt(VAN_ARRIVES - DRIVE_SECONDS - 0.1)).toBeNull();
    expect(vanAt(timeOfDay("morning", 0))).toBeNull();
  });

  test("stands at the crate from the moment it arrives until the day ends", () => {
    for (const time of [VAN_ARRIVES, VAN_ARRIVES + 45, DAY_SECONDS - 0.1]) expect(vanAt(time)?.share).toBeCloseTo(PARKED_AT);
  });

  test("drives in early for a full order, when it is told when to come", () => {
    const early = 40;
    expect(vanAt(early - DRIVE_SECONDS - 0.1, early)).toBeNull();
    expect(vanAt(early - 1, early)?.share).toBeLessThan(PARKED_AT);
    expect(vanAt(early + 1, early)?.share).toBe(PARKED_AT);
    expect(vanAt(early + LOAD_SECONDS + DRIVE_SECONDS / 2, early, early)?.share).toBeGreaterThan(PARKED_AT);
    expect(vanAt(early + LOAD_SECONDS + DRIVE_SECONDS + 0.1, early, early)).toBeNull();
  });

  test("brakes to a stop instead of halting at speed", () => {
    const speed = (time: number) => ((vanAt(time)?.share ?? 0) - (vanAt(time - 0.1)?.share ?? 0)) / 0.1;
    expect(speed(VAN_ARRIVES)).toBeLessThan(speed(VAN_ARRIVES - DRIVE_SECONDS / 2) * 0.1);
  });

  test("waits for the crate to be loaded, then drives off and is gone before the night", () => {
    expect(vanAt(LEAVES)?.share).toBeCloseTo(PARKED_AT);
    expect(vanAt(LEAVES + DRIVE_SECONDS / 2)?.share).toBeGreaterThan(PARKED_AT);
    expect(vanAt(timeOfDay("night", NIGHT_SECONDS))).toBeNull();
  });

  test("never jumps along the road", () => {
    const times = Array.from({ length: 2000 }, (_, step) => VAN_ARRIVES - DRIVE_SECONDS + step / 60);
    const shares = times.flatMap((time) => vanAt(time)?.share ?? []);
    const largest = Math.max(...shares.slice(1).map((share, index) => share - (shares[index] ?? 0)));
    expect(largest).toBeLessThan(0.006);
    expect(Math.min(...shares.slice(1).map((share, index) => share - (shares[index] ?? 0)))).toBeGreaterThanOrEqual(0);
  });

  test("bounces on arrival and then settles", () => {
    const bounces = Array.from({ length: 60 }, (_, step) => Math.abs(vanAt(VAN_ARRIVES + step / 60)?.bounce ?? 0));
    expect(Math.max(...bounces)).toBeGreaterThan(0.5);
    expect(Math.abs(vanAt(VAN_ARRIVES)?.bounce ?? 1)).toBeLessThan(0.01);
    expect(Math.abs(vanAt(VAN_ARRIVES + 5)?.bounce ?? 1)).toBeLessThan(0.02);
  });

  test("counts time onward from day through dusk to night", () => {
    expect(timeOfDay("day", DAY_SECONDS)).toBe(0);
    expect(timeOfDay("dusk", DUSK_SECONDS)).toBe(DAY_SECONDS);
    expect(timeOfDay("night", NIGHT_SECONDS)).toBe(DAY_SECONDS + DUSK_SECONDS);
  });
});

describe("the van's road", () => {
  test("stays out of reach of every player", () => {
    for (const corner of everywhere.flatMap(corners)) {
      expect(Math.max(Math.abs(corner.x), Math.abs(corner.z))).toBeGreaterThan(FARM_HALF_SIZE + PLAYER_RADIUS);
    }
  });

  test("keeps clear of the fence", () => {
    for (const { x, z } of everywhere.flatMap(corners)) {
      if (Math.abs(z) < FENCE_LINE && !isGateway(z)) expect(x).toBeGreaterThan(FENCE_LINE + 0.2);
    }
  });

  test("goes through the fence only at a way in, whatever land is owned", () => {
    const lands: readonly Owned[] = Array.from({ length: 16 }, (_, bits) => ({ south: (bits & 1) > 0, east: (bits & 2) > 0, west: (bits & 4) > 0, north: (bits & 8) > 0 }));
    const outline = everywhere.flatMap((share) => [...corners(share), roadAt(share)]);
    for (const land of lands) {
      for (const box of fenceFor(land)) {
        const touching = outline.filter(({ x, z }) => Math.abs(x - box.x) < box.halfWidth + 0.25 && Math.abs(z - box.z) < box.halfDepth + 0.25);
        expect(touching, `${landKey(land)} fence at ${box.x.toFixed(1)}, ${box.z.toFixed(1)}`).toHaveLength(0);
      }
    }
  });

  test("has no tree standing on or leaning over it", () => {
    expect(Math.min(...woods().map(distanceToRoad))).toBeGreaterThan(VAN_SIZE.width / 2 + 1.5);
  });
});
