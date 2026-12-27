import { describe, expect, test } from "vitest";
import type { Box } from "../../../shared/movement";
import { LAND, OBSTACLES, SIGN_REACH } from "../../../shared/tuning";
import { ALL_ENTRANCES, entrancesFor, ENTRANCES, FENCE_LINE, fenceFor, gapBetween, HOME_ONLY, isOpen, LAND_IDS, landKey, type Owned, WORLD_OBSTACLES } from "../../../shared/world";
import { fencePatches, flowerPatches, SCENES } from "./dressing";
import { blocksTheWay, corridorsFor, landPlan, ringPlan, RUSTLES_WITH, SOLID_RADIUS, wayNear, zonePlan } from "./land";
import { BARN, distanceToPath, fenceArt, footprintOf, isOnField, lanternsFor, signsFor, SOLIDS } from "./layout";

/** How far the art may differ from the rules' box before a player would notice, in meters. */
const TOLERANCE = 0.15;

const boxOf = (place: { x: number; z: number; size?: readonly number[]; turn?: number }): Box => {
  const [width = 0, , depth = 0] = place.size ?? [];
  return { x: place.x, z: place.z, ...footprintOf({ size: [width, 0, depth], turn: place.turn }) };
};
const length = (boxes: readonly Box[]) => boxes.reduce((sum, box) => sum + 2 * Math.max(box.halfWidth, box.halfDepth), 0);
const count = (plan: Readonly<Record<string, readonly unknown[]>>) => Object.values(plan).reduce((sum, spots) => sum + spots.length, 0);

/** All 16 ways the land can be owned. */
const EVERY_COMBINATION: readonly Owned[] = Array.from({ length: 16 }, (_, bits) => ({ south: (bits & 1) > 0, east: (bits & 2) > 0, west: (bits & 4) > 0, north: (bits & 8) > 0 }));

/** The opening of a way in, a little narrower than it is, as a thin box across the fence. */
function gapOf(way: (typeof ENTRANCES)[number]): Box {
  const isLevel = way.side === "north" || way.side === "south";
  return { x: way.x, z: way.z, halfWidth: isLevel ? way.width / 2 - 0.02 : 0.05, halfDepth: isLevel ? 0.05 : way.width / 2 - 0.02 };
}

describe("the art of the farm, for every combination of land owned", () => {
  test("draws every solid thing of the rules where the rules put it, at the size they give it", () => {
    for (const obstacle of WORLD_OBSTACLES.filter(({ kind }) => !["kitchen", "crate", "workbench", "barn"].includes(kind))) {
      const art = SOLIDS.find(({ kind }) => kind === obstacle.kind);
      expect(art, obstacle.kind).toBeDefined();
      const drawn = boxOf(art ?? { x: 0, z: 0 });
      for (const key of ["x", "z", "halfWidth", "halfDepth"] as const) expect(Math.abs(drawn[key] - obstacle[key]), `${obstacle.kind} ${key}`).toBeLessThanOrEqual(TOLERANCE);
    }
  });

  test("covers the barn's counter with bales while the north is wild, and leaves it to the kitchen's own counter once bought", () => {
    const counter = WORLD_OBSTACLES.find(({ kind }) => kind === "barn");
    if (!counter) throw new Error("The rules have no barn counter");
    const bales = (land: Owned) => (landPlan(land)["HayBales"] ?? []).map(boxOf).filter((box) => gapBetween(box, counter) < 0);
    const covered = bales(HOME_ONLY);
    expect(Math.min(...covered.map((box) => box.x - box.halfWidth))).toBeCloseTo(counter.x - counter.halfWidth, 0);
    expect(Math.max(...covered.map((box) => box.x + box.halfWidth))).toBeCloseTo(counter.x + counter.halfWidth, 0);
    expect(bales({ ...HOME_ONLY, north: true })).toEqual([]);
  });

  test("draws the fence exactly over the rules' fence, except where the barn's front wall is the fence, and nothing across a way in", () => {
    for (const land of EVERY_COMBINATION) {
      const rules = fenceFor(land);
      const sections = fenceArt(land).map(boxOf);
      const wall = land.north ? BARN.halfWidth * 2 : 0;
      expect(length(sections), landKey(land)).toBeCloseTo(length(rules) - wall, 2);
      for (const section of sections) expect(rules.some((box) => gapBetween(section, box) < -0.01), landKey(land)).toBe(true);
      for (const way of entrancesFor(land)) for (const section of sections) expect(gapBetween(section, gapOf(way)), `${landKey(land)} ${way.id}`).toBeGreaterThan(0);
    }
  });

  test("stands the barn with its front on the north fence, clear of every way in and the track pests take to it", () => {
    const front: Box = { x: BARN.x, z: BARN.front, halfWidth: BARN.halfWidth, halfDepth: 0.05 };
    expect(fenceFor({ ...HOME_ONLY, north: true }).some((box) => gapBetween(front, box) < 0)).toBe(true);
    const barn: Box = { x: BARN.x, z: BARN.front - 4, halfWidth: BARN.halfWidth, halfDepth: 4 };
    for (const land of EVERY_COMBINATION) {
      for (const corridor of corridorsFor(land)) expect(gapBetween(barn, corridor), landKey(land)).toBeGreaterThan(0);
      expect(isOpen({ x: BARN.x, z: BARN.front - 0.3 }, land)).toBe(false);
    }
  });

  test("puts nothing solid-looking on open ground, or on the way pests walk in, but what stands for something solid of the rules", () => {
    // The bales over the barn's counter mark where the rules already have something in the way.
    const isRulesSolid = (spot: { x: number; z: number }) => WORLD_OBSTACLES.some((each) => Math.abs(spot.x - each.x) <= each.halfWidth && Math.abs(spot.z - each.z) <= each.halfDepth);
    for (const land of EVERY_COMBINATION) {
      const solid = Object.entries(landPlan(land)).filter(([model]) => model in SOLID_RADIUS);
      expect(solid.length).toBeGreaterThan(10);
      for (const [model, spots] of solid) {
        for (const spot of spots.filter((each) => !isRulesSolid(each))) expect(blocksTheWay(spot, (SOLID_RADIUS[model] ?? 0) * (spot.scale ?? 1), land), `${landKey(land)}: ${model} at ${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}`).toBe(false);
      }
    }
  });

  test("hangs a lantern beside every open way in, just outside the fence and out of the gap, and one at the bell", () => {
    for (const land of EVERY_COMBINATION) {
      const ways = entrancesFor(land);
      const lanterns = lanternsFor(land);
      expect(lanterns).toHaveLength(ways.length + 1);
      for (const lantern of lanterns.slice(0, -1)) {
        expect(isOpen(lantern, land), landKey(land)).toBe(false);
        for (const way of ways) expect(gapBetween({ ...lantern, halfWidth: 0.1, halfDepth: 0.1 }, gapOf(way)), `${landKey(land)} ${way.id}`).toBeGreaterThan(0.2);
      }
    }
  });

  test("puts a sign where each piece of land that is still for sale is bought, and none once it is sold", () => {
    for (const land of EVERY_COMBINATION) {
      const signs = signsFor(land);
      expect(signs.map(({ land: id }) => id)).toEqual(LAND_IDS.filter((id) => !land[id]));
      for (const sign of signs) {
        expect(Math.hypot(sign.x - LAND[sign.land].sign.x, sign.z - LAND[sign.land].sign.z)).toBeLessThan(SIGN_REACH);
        for (const way of entrancesFor(land)) expect(Math.hypot(sign.x - way.x, sign.z - way.z), `${sign.land} by ${way.id}`).toBeGreaterThan(way.width / 2 + 0.5);
      }
    }
  });
});

describe("the land as it is bought", () => {
  test("is the woods that always stand, and each piece of land wild or tended, with nothing lost or counted twice", () => {
    for (const land of EVERY_COMBINATION) {
      const parts = [ringPlan(), ...LAND_IDS.map((id) => zonePlan(id, land[id]))];
      expect(parts.reduce((sum, plan) => sum + count(plan), 0)).toBe(count(landPlan(land)));
    }
  });

  test("grows nothing taller than a tuft on a piece of land once it is tended", () => {
    for (const id of LAND_IDS) expect(Object.keys(zonePlan(id, true)).every((model) => !(model in SOLID_RADIUS)), id).toBe(true);
  });

  test("has plants around where pests gather at every way in, so each way's trees can rustle", () => {
    for (const land of EVERY_COMBINATION) {
      const shaking = new Set(Object.entries(landPlan(land)).flatMap(([model, spots]) => spots.map((spot) => wayNear(model, spot))));
      for (const way of entrancesFor(land)) {
        const withIt = RUSTLES_WITH[ALL_ENTRANCES.indexOf(way)] ?? [];
        expect(withIt.some((index) => shaking.has(index)), `${landKey(land)} ${way.id}`).toBe(true);
      }
    }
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

  test("stands the notice board off every path, with room for a slug between it and anything else solid", () => {
    const board = OBSTACLES.find(({ kind }) => kind === "noticeBoard");
    if (!board) throw new Error("The rules have no notice board");
    const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: board.x + sx * board.halfWidth, z: board.z + sz * board.halfDepth })));

    for (const corner of [...corners, board]) expect(distanceToPath(corner)).toBeGreaterThan(0);
    for (const other of OBSTACLES.filter((each) => each !== board)) expect(gapBetween(board, other), other.kind).toBeGreaterThanOrEqual(0.7);
    expect(SCENES.some((prop) => gapBetween(boxOf(prop), board) < 0)).toBe(false);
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
