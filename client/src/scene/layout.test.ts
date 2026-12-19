import { describe, expect, test } from "vitest";
import type { Box } from "../../../shared/movement";
import { OBSTACLES } from "../../../shared/tuning";
import { ENTRANCES, FENCE, FENCE_LINE, gapBetween } from "../../../shared/world";
import { fencePatches, flowerPatches, SCENES } from "./dressing";
import { blocksTheWay, landPlan, SOLID_RADIUS, splitRustlers } from "./land";
import { distanceToPath, fenceSections, footprintOf, isOnField, SOLIDS } from "./layout";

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

describe("the small scenes on the farm", () => {
  /** Lower than this, in meters, nobody takes it for cover. */
  const LOW = 1;
  /** Or so thin, in square meters of ground, that it plainly hides nothing. */
  const THIN = 0.6;
  /** Room kept free around paths, the plots and the rules' obstacles, in meters. */
  const CLEAR = 0.15;
  /** How far in from each way in stays open for the fights there, in meters. */
  const WAY_IN = 4.5;

  test("are all low, flat or thin, so none looks like it blocks", () => {
    for (const { model, size } of SCENES) {
      const [width, height, depth] = size;
      expect(height <= LOW || width * depth <= THIN, model).toBe(true);
    }
  });

  test("stand inside the fence, off the paths and the plots, clear of the obstacles and of the ways in", () => {
    for (const prop of SCENES) {
      const box = boxOf(prop);
      const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: prop.x + sx * box.halfWidth, z: prop.z + sz * box.halfDepth })));
      expect(Math.abs(prop.x) + box.halfWidth < FENCE_LINE.east && Math.abs(prop.z) + box.halfDepth < FENCE_LINE.south, `${prop.model} inside`).toBe(true);
      for (const corner of [...corners, prop]) expect(distanceToPath(corner), `${prop.model} off the path`).toBeGreaterThan(CLEAR);
      expect(isOnField(prop, Math.max(box.halfWidth, box.halfDepth) + CLEAR), `${prop.model} off the plots`).toBe(false);
      for (const obstacle of OBSTACLES) {
        const apart = Math.max(Math.abs(prop.x - obstacle.x) - obstacle.halfWidth - box.halfWidth, Math.abs(prop.z - obstacle.z) - obstacle.halfDepth - box.halfDepth);
        expect(apart, `${prop.model} clear of the ${obstacle.kind}`).toBeGreaterThan(CLEAR);
      }
      for (const way of ENTRANCES) expect(Math.hypot(prop.x - way.x, prop.z - way.z), `${prop.model} clear of the ${way.id} way in`).toBeGreaterThan(WAY_IN);
    }
  });

  test("put flowers and fence plants only inside the fence and off the paths", () => {
    const plants = [...flowerPatches(3).flat(), ...Object.values(fencePatches()).flat()];
    expect(plants.length).toBeGreaterThan(100);
    for (const spot of plants) {
      expect(Math.abs(spot.x) < FENCE_LINE.east && Math.abs(spot.z) < FENCE_LINE.south).toBe(true);
      expect(isOnField(spot, 0.2)).toBe(false);
    }
  });
});
