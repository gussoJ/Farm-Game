import { expect, test } from "vitest";
import { EMPTY_TREE, type RankId, type Tree } from "../../../shared/skills";
import { hatAt } from "./portrait";

const tree = (ranks: Partial<Record<RankId, number>>, knacks: Tree["knacks"] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });

test("the mark on the post goes up with agility alone, and the tallest farmer still fits the picture", () => {
  const usual = hatAt(EMPTY_TREE);
  const tallest = hatAt(tree({ wind: 4, spring: 4, stride: 4 }, ["runAndGun", "vault", "flow", "sweep"]));

  expect(hatAt(tree({ wind: 1 }))).toBeGreaterThan(usual);
  expect(hatAt(tree({ grit: 4 }))).toBe(usual);
  expect(tallest).toBeLessThan(0.95);
});
