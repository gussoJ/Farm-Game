import { expect, test } from "vitest";
import { tileCenter } from "../../../shared/field";
import { aCrow, aSlug } from "../../../shared/testWorld";
import { calling, nightLoops } from "./night";

const here = { x: 0, z: 0 };

test("a crow calls when it comes in and when it dares to come back, and is quiet otherwise", () => {
  const scared = aCrow({ act: "flee", since: 1 });

  expect(calling([], [scared])).toEqual([scared]);
  expect(calling([scared], [aCrow({ act: "flee", since: 2 })])).toEqual([]);
  expect(calling([scared], [aCrow()])).toHaveLength(1);
  expect(calling([aCrow()], [aCrow({ x: 3 })])).toEqual([]);
});

test("wings are heard from the closest crow in the air", () => {
  const crows = [aCrow({ id: 1, x: 9 }), aCrow({ id: 2, x: 3 }), aCrow({ id: 3, x: 1, height: 0 })];

  expect(nightLoops([], crows, here).wings).toMatchObject({ id: 2 });
  expect(nightLoops([], [aCrow({ height: 0 })], here).wings).toBeNull();
});

test("chewing is heard only from slugs at a wall, not from slugs at a crop", () => {
  const atCrop = aSlug({ ...tileCenter(0), act: "eat" });
  const atWall = aSlug({ id: 4, x: -8, z: 8, act: "eat" });

  expect(nightLoops([atCrop], [], here).chew).toBeNull();
  expect(nightLoops([atCrop, atWall], [], here).chew).toMatchObject({ id: 4 });
  expect(nightLoops([aSlug({ id: 4, x: -8, z: 8 })], [], here).chew).toBeNull();
});
