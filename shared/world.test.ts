import { describe, expect, test } from "vitest";
import { isInside } from "./movement";
import { distance } from "./state";
import { GRID, KITCHEN, OBSTACLES, PLAYER_RADIUS, TILE_SIZE, WELL } from "./tuning";
import {
  clampToOpen,
  ENTRANCES,
  FENCE,
  FENCE_LINE,
  isBuildableGround,
  isOpen,
  squareAt,
  squareCenter,
  tileCenter,
  VAN_LANE,
  ZONES,
} from "./world";

const squareOn = (x: number, z: number) => squareAt({ x, z }) ?? -1;

describe("the world", () => {
  test("only the home farm is open", () => {
    expect(isOpen({ x: 0, z: 0 })).toBe(true);
    expect(isOpen({ x: 25, z: 0 })).toBe(false);
    expect(isOpen({ x: 0, z: -20 })).toBe(false);
    expect(ZONES.filter((zone) => isOpen({ x: (zone.minX + zone.maxX) / 2, z: (zone.minZ + zone.maxZ) / 2 })).map(({ id }) => id)).toEqual(["home"]);
  });

  test("players are kept on open ground, even when they head for a way in", () => {
    const gate = ENTRANCES.find(({ id }) => id === "gate");
    expect(clampToOpen({ x: 30, z: gate?.z ?? 0 })).toEqual({ x: 18, z: gate?.z });
    expect(clampToOpen({ x: -40, z: -40 })).toEqual({ x: -18, z: -15 });
    expect(clampToOpen({ x: 1, z: 2 })).toEqual({ x: 1, z: 2 });
  });

  test("six ways in, each 3.2 m wide, with nothing of the fence in them", () => {
    expect(ENTRANCES).toHaveLength(6);
    for (const way of ENTRANCES) {
      expect(way.width).toBe(3.2);
      expect(FENCE.some((box) => isInside(way, box, way.width / 2 - 0.01))).toBe(false);
      expect(distance(way, way.spawn)).toBeCloseTo(7);
      expect(isOpen(way.spawn)).toBe(false);
    }
  });

  test("the fence closes every side between its ways in", () => {
    const west = (z: number) => FENCE.some((box) => isInside({ x: FENCE_LINE.west, z }, box, 0));
    expect(west(-10)).toBe(true);
    expect(west(2)).toBe(false);
    expect(west(14)).toBe(true);
    const corner = FENCE.some((box) => isInside({ x: FENCE_LINE.east, z: FENCE_LINE.south }, box, 0));
    expect(corner).toBe(true);
  });

  test("the log and the pond are the only things shots fly over", () => {
    expect(OBSTACLES.filter(({ stopsShots }) => !stopsShots).map(({ kind }) => kind)).toEqual(["log", "pond"]);
  });

  test("nothing that stands in the world is out of reach of the players or covers a tile", () => {
    for (const box of OBSTACLES) {
      expect(isOpen(box)).toBe(true);
      for (let tile = 0; tile < 48; tile += 1) expect(isInside(tileCenter(tile), box, PLAYER_RADIUS)).toBe(false);
    }
  });
});

describe("ground to build on", () => {
  test("free open ground can take a wall, the soil only a sprinkler", () => {
    expect(isBuildableGround(squareOn(0, -4), false, 1)).toBe(true);
    expect(isBuildableGround(squareOn(tileCenter(5).x, tileCenter(5).z), false, 1)).toBe(false);
    expect(isBuildableGround(squareOn(tileCenter(5).x, tileCenter(5).z), true, 1)).toBe(true);
    expect(isBuildableGround(squareOn(0, -4), true, 1)).toBe(false);
  });

  test("nothing within a meter of the well or the crate, nor in the van's lane, nor outside the fence", () => {
    expect(isBuildableGround(squareOn(WELL.x + 1.9, WELL.z), false, 1)).toBe(false);
    expect(isBuildableGround(squareOn(WELL.x + 3.4, WELL.z), false, 1)).toBe(true);
    expect(isBuildableGround(squareOn(KITCHEN.crate.x - 1.4, KITCHEN.crate.z), false, 1)).toBe(false);
    expect(isBuildableGround(squareOn(VAN_LANE.x, VAN_LANE.z), false, 1)).toBe(false);
    expect(isBuildableGround(squareOn(24, 0), false, 1)).toBe(false);
    expect(isBuildableGround(GRID.columns * GRID.rows, false, 1)).toBe(false);
  });

  test("the edge squares of the home farm can be built on", () => {
    const edge = squareCenter(squareOn(-17.5, 0));
    expect(edge.x).toBeCloseTo(-17.5);
    expect(isBuildableGround(squareOn(-17.5, 0), false, 1)).toBe(true);
    expect(isBuildableGround(squareOn(-17.5 - TILE_SIZE, 0), false, 1)).toBe(false);
  });
});
