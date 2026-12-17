import { describe, expect, test } from "vitest";
import type { Box } from "../../../shared/movement";
import { OBSTACLES } from "../../../shared/tuning";
import { ENTRANCES, FENCE, gapBetween } from "../../../shared/world";
import { blocksTheWay, landPlan, SOLID_RADIUS, splitRustlers } from "./land";
import { fenceSections, footprintOf, SOLIDS } from "./layout";

/** How far the art may differ from the rules' box before a player would notice, in meters. */
const TOLERANCE = 0.15;

const boxOf = (place: { x: number; z: number; size?: readonly number[]; turn?: number }): Box => {
  const [width = 0, , depth = 0] = place.size ?? [];
  return { x: place.x, z: place.z, ...footprintOf({ size: [width, 0, depth], turn: place.turn }) };
};

describe("the art of the home farm", () => {
  test("draws every solid thing of the rules where the rules put it, at the size they give it", () => {
    for (const obstacle of OBSTACLES.filter(({ kind }) => !["kitchen", "crate", "workbench"].includes(kind))) {
      const art = SOLIDS.find(({ kind }) => kind === obstacle.kind);
      expect(art, obstacle.kind).toBeDefined();
      const drawn = boxOf(art ?? { x: 0, z: 0 });
      for (const key of ["x", "z", "halfWidth", "halfDepth"] as const) expect(Math.abs(drawn[key] - obstacle[key]), `${obstacle.kind} ${key}`).toBeLessThanOrEqual(TOLERANCE);
    }
  });

  test("draws the fence exactly over the rules' fence, and nothing across a way in", () => {
    const sections = fenceSections(FENCE).map(boxOf);
    const length = (boxes: readonly Box[]) => boxes.reduce((sum, box) => sum + 2 * Math.max(box.halfWidth, box.halfDepth), 0);
    expect(length(sections)).toBeCloseTo(length(FENCE), 3);
    for (const section of sections) expect(FENCE.some((box) => gapBetween(section, box) < -0.01)).toBe(true);
    for (const way of ENTRANCES) {
      const gap: Box = { x: way.x, z: way.z, halfWidth: way.side === "north" || way.side === "south" ? way.width / 2 - 0.02 : 0.05, halfDepth: way.side === "north" || way.side === "south" ? 0.05 : way.width / 2 - 0.02 };
      for (const section of sections) expect(gapBetween(section, gap), way.id).toBeGreaterThan(0);
    }
  });

  test("puts nothing solid-looking on open ground, or on the way pests walk in", () => {
    const solid = Object.entries(landPlan()).filter(([model]) => model in SOLID_RADIUS);
    expect(solid.length).toBeGreaterThan(10);
    for (const [model, spots] of solid) {
      for (const spot of spots) expect(blocksTheWay(spot, (SOLID_RADIUS[model] ?? 0) * (spot.scale ?? 1)), `${model} at ${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}`).toBe(false);
    }
  });
});

describe("the plants that rustle", () => {
  test("are those near where pests gather, with nothing lost or counted twice", () => {
    const plan = landPlan();
    const { rest, byWay } = splitRustlers(plan);
    const count = (each: Readonly<Record<string, readonly unknown[]>>) => Object.values(each).reduce((sum, spots) => sum + spots.length, 0);
    expect(count(rest) + byWay.reduce((sum, way) => sum + count(way), 0)).toBe(count(plan));
    expect(byWay.every((way) => count(way) > 0)).toBe(true);
  });
});
