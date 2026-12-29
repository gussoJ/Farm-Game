import { expect, test } from "vitest";
import { apart } from "./pointers";

test("arrows that would lie on top of each other become one, the first and most pressing", () => {
  const at = (x: number, icon: string) => ({ pointer: { x, y: 64, turn: 0 }, icon });

  expect(apart([at(500, "slug"), at(520, "crow"), at(900, "crow")])).toEqual([at(500, "slug"), at(900, "crow")]);
});
