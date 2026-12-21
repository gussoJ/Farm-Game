import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import type { Farm } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { TECH } from "../../../shared/tuning";
import { addPurchase, DOES, type Purchase, purchaseOf, purchaseWords, seedFacts, upgradeFor } from "./shop";

test("a run of the same purchase is one line that counts up", () => {
  const list = [
    { slot: 1, what: "tomato", count: 5 },
    { slot: 1, what: "tomato", count: 1 },
    { slot: 0, what: "tomato", count: 1 },
  ] as const;

  expect(list.reduce<readonly Purchase[]>(addPurchase, [])).toEqual([
    { slot: 0, what: "tomato", count: 1 },
    { slot: 1, what: "tomato", count: 6 },
  ]);
});

test("only the latest few are kept, newest first", () => {
  const all = ["carrot", "turret", "pumpkin", "carrot", "tomato"] as const;
  const list = all.reduce<readonly Purchase[]>((before, what) => addPurchase(before, { slot: 0, what, count: 1 }), []);
  expect(list.map(({ what }) => what)).toEqual(["tomato", "carrot", "pumpkin"]);
});

test("seeds and upgrades share one log", () => {
  expect(purchaseOf({ type: "bought", slot: 1, crop: "tomato", count: 5 })).toEqual({ slot: 1, what: "tomato", count: 5 });
  expect(purchaseOf({ type: "boughtTech", slot: 0, tech: "turret" })).toEqual({ slot: 0, what: "turret", count: 1 });
  expect(purchaseOf({ type: "done", stove: 0 })).toBeNull();

  expect(purchaseWords({ what: "tomato", count: 1 })).toBe("1 tomato seed");
  expect(purchaseWords({ what: "bigCan", count: 1 })).toBe("the Big Watering Can");
  expect(purchaseWords({ what: "sprinkler", count: 1 })).toBe("a Sprinkler");
  expect(purchaseWords({ what: "turret", count: 2 })).toBe("2 Scarecrow Turrets");
});

test("each seed says how long it grows and which dishes it is for", () => {
  expect(seedFacts("carrot")).toEqual({ grows: "Ripe in 2 days", dishes: ["soup", "pie", "stew", "feast"] });
  expect(seedFacts("tomato")).toEqual({ grows: "Ripe in 3 days", dishes: ["sauce", "stew", "feast"] });
});

test("a plant that guards says how long it grows and what it does, with the numbers the rules use", () => {
  const thorn = seedFacts("thornbush");
  expect(thorn.grows).toMatch(/^Grown in 2 days\. Slugs crawling through lose 12 health/);
  expect(thorn.dishes).toEqual([]);
  expect(seedFacts("puffball").grows).toContain("25 damage");
  expect(purchaseWords({ what: "marigold", count: 5 })).toBe("5 marigold seeds");
});

describe("a farm upgrade", () => {
  const none = { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0 };
  const viewWith = (farm: Partial<Farm>) => viewOf(testWorld({ farm: { phase: "morning", tech: none, ...farm } }), 0);

  test("can be bought with enough money, up to its limit", () => {
    const rich = { money: 1000 };
    expect(upgradeFor(viewWith(rich), "turret")).toMatchObject({ canBuy: true, isFull: false, owned: "0 of 2" });
    expect(upgradeFor(viewWith({ ...rich, tech: { ...none, turret: 2 } }), "turret")).toMatchObject({ canBuy: false, isFull: true, owned: "2 of 2" });
    expect(upgradeFor(viewWith({ money: TECH.turret.price - 1 }), "turret")).toMatchObject({ canBuy: false, isFull: false });
  });

  test("says out loud why it cannot be bought", () => {
    expect(upgradeFor(viewWith({ money: 0 }), "bigCan").label).toBe(`Buy the Big Watering Can for ${TECH.bigCan.price}. Not enough money`);
    expect(upgradeFor(viewWith({ money: 999, tech: { ...none, sprinkler: 2 } }), "sprinkler").label).toBe("Sprinkler: you have 2, and that is the most a farm can have");
  });

  test("warns that the turret does not see crows", () => {
    expect(DOES.turret).toContain("not crows");
  });
});
