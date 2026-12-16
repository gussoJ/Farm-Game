import { describe, expect, test } from "vitest";
import { nearestExit } from "./enemies";
import { squareCenter, tileCenter } from "./field";
import { isInside } from "./movement";
import { nextRandom } from "./random";
import { nearestByRoute, routeTo } from "./route";
import { distance, type Farm, type Point, type Structure, type World } from "./state";
import { aSlug, aStructure, bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { canPlace } from "./structures";
import { FARM_HALF_SIZE, GRID, OBSTACLES, SLUG, TICK_HZ, WALL } from "./tuning";

const away = { x: 11.9, z: 11.9 };
const TILES = bareFarm().tiles.map((_, tile) => tile);
/** Spots along all four edges of the farm, where slugs arrive. */
const EDGE: readonly Point[] = Array.from({ length: 25 }, (_, index) => index - FARM_HALF_SIZE).flatMap((along) => [
  { x: along, z: -FARM_HALF_SIZE },
  { x: along, z: FARM_HALF_SIZE },
  { x: -FARM_HALF_SIZE, z: along },
  { x: FARM_HALF_SIZE, z: along },
]);
const plantedOnly = (...tiles: readonly number[]): Farm["tiles"] =>
  bareFarm().tiles.map((tile, index) => (tiles.includes(index) ? { ...tile, crop: "carrot" } : tile));

/** Follows a route step by step, the way a slug does. Returns every spot on the way. */
function follow(from: Point, to: Point): readonly Point[] {
  const step = SLUG.speed / TICK_HZ;
  const path = [from];
  let at = from;
  for (let count = 0; count < 2000 && distance(at, to) > 0.001; count += 1) {
    const { next } = routeTo(at, to);
    const gap = distance(at, next);
    const share = Math.min(1, step / gap);
    at = { x: at.x + (next.x - at.x) * share, z: at.z + (next.z - at.z) * share };
    path.push(at);
  }
  return path;
}

describe("the way around obstacles", () => {
  test("is the straight line when nothing is in between", () => {
    const route = routeTo({ x: -3, z: 0 }, { x: 3, z: 1 });

    expect(route.next).toEqual({ x: 3, z: 1 });
    expect(route.length).toBeCloseTo(Math.hypot(6, 1));
  });

  test("never touches an obstacle, and always arrives, from every edge to every tile", () => {
    for (const from of EDGE) {
      for (const tile of TILES) {
        const path = follow(from, tileCenter(tile));
        expect(path.at(-1)?.x).toBeCloseTo(tileCenter(tile).x, 2);
        expect(path.some((spot) => OBSTACLES.some((box) => isInside(spot, box, SLUG.clearance - 0.001)))).toBe(false);
      }
    }
  });

  test("leads out of an obstacle, for a slug that was saved inside one", () => {
    for (const { x, z } of OBSTACLES) {
      const path = follow({ x, z }, tileCenter(8));
      expect(distance(path.at(-1) ?? { x, z }, tileCenter(8))).toBeLessThan(0.01);
    }
  });

  test("decides which crop is nearest, not the straight line through an obstacle", () => {
    const [well] = OBSTACLES;
    const from = { x: well.x, z: well.z - 1.3 };
    const behind = { name: "behind the well", x: well.x, z: well.z + 1.3 };
    const beside = { name: "beside it", x: well.x + 2.8, z: well.z - 1.3 };

    expect(distance(from, behind)).toBeLessThan(distance(from, beside));
    expect(nearestByRoute(from, [behind, beside])?.goal.name).toBe("beside it");
  });
});

describe("slugs never get stuck", () => {
  /** Runs until every slug ate and left. Generous, but a stuck slug never gets there. */
  const isOver = (start: World, seconds: number) => {
    let now = start;
    for (let passed = 0; passed < seconds; passed += 5) {
      now = { ...run({ ...now, farm: { ...now.farm, secondsLeft: 170 } }, 5), events: [] };
      if (now.farm.slugs.length === 0) return true;
    }
    return false;
  };

  test("a full slug finds its way off the farm from every tile", () => {
    const slugs = TILES.map((tile) => aSlug({ id: tile, ...tileCenter(tile), full: true }));
    expect(slugs.every((slug) => distance(slug, nearestExit(slug)) > 0)).toBe(true);

    expect(isOver(testWorld({ farm: { ...QUIET_NIGHT, slugs }, one: away, two: away }), 60)).toBe(true);
  });

  test("from anywhere on the edge, each one gets its crop and leaves", () => {
    for (let first = 0; first < EDGE.length; first += TILES.length) {
      const slugs = EDGE.slice(first, first + TILES.length).map((spot, id) => aSlug({ id, ...spot }));
      const start = testWorld({ farm: { ...QUIET_NIGHT, tiles: plantedOnly(...TILES), slugs }, one: away, two: away });

      expect(isOver(start, 120)).toBe(true);
    }
  });

  test("not even among walls built all over the farm", () => {
    let random = 5;
    const roll = () => {
      const [value, next] = nextRandom(random);
      random = next;
      return value;
    };
    for (let round = 0; round < 8; round += 1) {
      const empty = testWorld({ farm: { walls: 1 }, one: away, two: away });
      const walls = Array.from({ length: GRID.columns * GRID.rows }, (_, square) => square)
        .filter((square) => roll() < 0.4 && canPlace(empty, { ...playerIn(empty, 0), ...squareCenter(square) }, "wall", square))
        .map((square): Structure => aStructure({ id: 1000 + square, square, hp: WALL.hp / 10 }));
      const slugs = Array.from({ length: 12 }, (_, id) => aSlug({ id, ...(EDGE[Math.floor(roll() * EDGE.length)] ?? away) }));
      const start = testWorld({ farm: { ...QUIET_NIGHT, tiles: plantedOnly(...TILES), structures: walls, slugs }, one: away, two: away });

      expect(walls.length).toBeGreaterThan(50);
      expect(isOver(start, 300)).toBe(true);
    }
  });
});
