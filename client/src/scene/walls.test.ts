import { describe, expect, test } from "vitest";
import { GRID, SHELL_WALL, WALL } from "../../../shared/tuning";
import { isColumn, lookOf, wallJoins, wallLook } from "./walls";

const wall = (square: number) => ({ kind: "wall", square }) as const;

describe("wallLook", () => {
  test("shows damage in three steps", () => {
    expect([WALL.hp, WALL.hp * 0.6, 1].map((hp) => wallLook(hp))).toEqual(["WallWhole", "WallCracked", "WallBroken"]);
  });

  test("a shell wall has three looks of its own, against its own, larger health", () => {
    const shell = (hp: number) => lookOf({ kind: "wall", shell: true, hp });
    expect([SHELL_WALL.hp, SHELL_WALL.hp * 0.6, WALL.hp * 0.6].map(shell)).toEqual(["ShellWall", "ShellWallCracked", "ShellWallBroken"]);
  });

  test("a wall that stands with more health is measured against that", () => {
    const strong = (hp: number) => lookOf({ kind: "wall", hp, most: 150 });
    expect([150, 90, 40].map(strong)).toEqual(["WallWhole", "WallCracked", "WallBroken"]);
  });
});

describe("wallJoins", () => {
  test("joins a row and a column once each", () => {
    const joins = wallJoins([wall(20), wall(21), wall(20 + GRID.columns)]);

    expect(joins).toEqual([
      { from: 20, to: 21, along: "x" },
      { from: 20, to: 20 + GRID.columns, along: "z" },
    ]);
  });

  test("does not join the right edge to the start of the next row", () => {
    expect(wallJoins([wall(GRID.columns - 1), wall(GRID.columns)])).toEqual([]);
  });

  test("leaves turrets and diagonal neighbors alone", () => {
    expect(wallJoins([wall(20), { kind: "turret", square: 21 }, wall(21 + GRID.columns)])).toEqual([]);
  });
});

describe("isColumn", () => {
  test("turns a wall only when all its neighbors are in front and behind", () => {
    const column = wallJoins([wall(20), wall(20 + GRID.columns)]);
    const corner = wallJoins([wall(20), wall(21), wall(20 + GRID.columns)]);

    expect([isColumn(20, column), isColumn(20, corner), isColumn(50, column)]).toEqual([true, false, false]);
  });
});
