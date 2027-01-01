import { describe, expect, it } from "vitest";
import { costOf, EMPTY_TREE, KNACKS, legalTree, RANKS, spentIn } from "../../shared/skills";
import { SKILLS } from "../../shared/tuning";
import { buysFor } from "./skills";

describe("the list a play script's player spends its points from", () => {
  it("spends 30 points in agility and strength, half in each", () => {
    const { tree, clicks } = buysFor(30);

    expect([costOf(tree), spentIn(tree, "agility"), spentIn(tree, "strength")]).toEqual([30, 15, 15]);
    expect(clicks).toHaveLength(24);
  });

  it("buys only what is open and paid for, however many points there are, and ends with both branches full", () => {
    for (let points = 0; points <= 40; points += 1) expect(legalTree(buysFor(points).tree, points), `${points} points`).toBe(true);
    const { ranks, knacks } = buysFor(80).tree;

    for (const id of RANKS) expect(ranks[id]).toBe(["agility", "strength"].includes(SKILLS.ranks[id].branch) ? SKILLS.steps : 0);
    expect([...knacks].sort()).toEqual(KNACKS.filter((id) => ["agility", "strength"].includes(SKILLS.knacks[id].branch)).sort());
  });

  it("clicks only what its tree lacks", () => {
    const own = buysFor(30).tree;

    expect(buysFor(30, own).clicks).toEqual([]);
    expect(buysFor(32, own).clicks).toEqual(buysFor(32).clicks.slice(24));
    expect(buysFor(1, EMPTY_TREE).clicks).toHaveLength(1);
  });
});
