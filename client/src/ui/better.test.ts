import { describe, expect, test } from "vitest";
import type { CraftedWeapon } from "../../../shared/state";
import { betterWith, LEVELS } from "./better";

const WEAPONS = Object.keys(LEVELS) as CraftedWeapon[];

describe("what a level makes better", () => {
  test("is told in a few plain words", () => {
    expect(betterWith("crossbow", 2)).toBe("reloads faster and hits harder");
    expect(betterWith("crossbow", 3)).toBe("reloads faster, hits harder and flies on after a kill");
    expect(betterWith("mortar", 2)).toBe("reloads faster, hits harder and bursts wider");
    expect(betterWith("mortar", 3)).toBe("reloads faster, hits harder and leaves slowing pulp");
    expect(betterWith("blunderbuss", 2)).toBe("reloads faster and fires more seeds");
    expect(betterWith("blunderbuss", 3)).toBe("reloads faster and staggers up close");
  });

  test("never claims what the numbers do not give, and never leaves out a quicker reload or a harder hit", () => {
    for (const weapon of WEAPONS) {
      LEVELS[weapon].slice(1).forEach((next, index) => {
        const now = LEVELS[weapon][index];
        const words = betterWith(weapon, index + 2);
        expect(words.includes("reloads faster")).toBe(now !== undefined && next.cooldown < now.cooldown);
        expect(words.includes("hits harder")).toBe(now !== undefined && next.damage > now.damage);
        expect(words).not.toBe("");
      });
    }
  });

  test("is nothing for a weapon's first level, or one past its last", () => {
    expect(betterWith("crossbow", 1)).toBe("");
    expect(betterWith("crossbow", LEVELS.crossbow.length + 1)).toBe("");
  });
});
