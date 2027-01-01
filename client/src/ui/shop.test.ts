import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_TECH } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { MORTAR_TURRET, TECH } from "../../../shared/tuning";
import { TURRET_ITEMS } from "../../../shared/turrets";
import { coins } from "../names";
import { aboutOf, addPurchase, CANNOT, comingKinds, DOES, liftOf, newInShop, PICTURES, type Purchase, purchaseOf, purchaseWords, seedFacts, SHELF, shopNotice, upgradeFor } from "./shop";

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
  const none = NO_TECH;
  /** A morning late enough for every kind to be on sale. */
  const viewWith = (farm: Partial<Farm>) => viewOf(testWorld({ farm: { phase: "morning", day: 30, tech: none, ...farm } }), 0);

  test("is never sold out when it is something built: its row says how many the farm has and what the next one costs", () => {
    const rich = { money: 100_000 };
    expect(upgradeFor(viewWith(rich), "turret")).toMatchObject({ canBuy: true, isFull: false, owned: "You have 0.", price: 375 });
    expect(upgradeFor(viewWith({ ...rich, tech: { ...none, turret: 2 } }), "turret")).toMatchObject({ canBuy: true, isFull: false, owned: "You have 2.", price: 430 });
    expect(upgradeFor(viewWith({ ...rich, tech: { ...none, turret: 29 } }), "turret")).toMatchObject({ canBuy: true, isFull: false, owned: "You have 29.", price: 18_775 });
    expect(upgradeFor(viewWith({ ...rich, tech: { ...none, sprinkler: 2 } }), "sprinkler")).toMatchObject({ canBuy: true, isFull: false, owned: "You have 2.", price: 575 });
    expect(upgradeFor(viewWith({ money: 429, tech: { ...none, turret: 2 } }), "turret")).toMatchObject({ canBuy: false, isFull: false });
  });

  test("says what is missing when the first of a kind waits for its material, however full the purse", () => {
    const short = viewWith({ money: 30_000, materials: { slime: 0, feathers: 1, shell: 3 } });

    expect(upgradeFor(short, "mortarTurret").owned).toBe("You have 0 of 3 slime.");
    expect(upgradeFor(short, "crowRattle").owned).toBe("You have 1 of 3 feathers.");
    expect(upgradeFor(short, "boltThrower").owned).toBe("You have 0.");
    expect(upgradeFor(viewWith({ tech: { ...none, crowRattle: 1 } }), "crowRattle").owned).toBe("You have 1.");
  });

  test("the can and the stove stay one each", () => {
    expect(upgradeFor(viewWith({ money: 1000 }), "quickStove")).toMatchObject({ canBuy: true, isFull: false, owned: "0 of 1", price: TECH.quickStove.price });
    expect(upgradeFor(viewWith({ money: 1000, tech: { ...none, quickStove: 1 } }), "quickStove")).toMatchObject({ canBuy: false, isFull: true, owned: "1 of 1" });
  });

  test("writes a long price with a thousands mark", () => {
    expect(coins(18_775)).toBe("18,775");
    expect(coins(430)).toBe("430");
  });

  test("a card that would pass the shelf's bottom edge is lifted by as much, and never out of its top", () => {
    const shelf = { top: 100, bottom: 400 };

    expect(liftOf({ top: 200, bottom: 292 }, shelf)).toBe(0);
    expect(liftOf({ top: 350, bottom: 442 }, shelf)).toBe(42);
    expect(liftOf({ top: 110, bottom: 202 }, { top: 100, bottom: 180 })).toBe(10);
  });

  test("the can's button reads as the play script looks for it", () => {
    // e2e/play/day.ts finds the button by this very label.
    expect(upgradeFor(viewWith({ money: TECH.bigCan.price }), "bigCan").label).toBe(`Buy the Big Watering Can for ${TECH.bigCan.price}`);
  });

  test("says out loud why it cannot be bought", () => {
    expect(upgradeFor(viewWith({ money: 0 }), "bigCan").label).toBe(`Buy the Big Watering Can for ${TECH.bigCan.price}. Not enough money`);
    expect(upgradeFor(viewWith({ money: 0, tech: { ...none, sprinkler: 2 } }), "sprinkler").label).toBe("Buy another Sprinkler for 575. Not enough money");
    expect(upgradeFor(viewWith({ money: 999, tech: { ...none, quickStove: 1 } }), "quickStove").label).toBe("Quick Stove: you have 1, and that is the most a farm can have");
  });

  test("the first of a new kind also costs what its prey leaves, and the next ones money alone", () => {
    const slime = (count: number) => ({ money: 1000, materials: { slime: count, feathers: 0, shell: 0 } });

    expect(upgradeFor(viewWith(slime(2)), "mortarTurret")).toMatchObject({ canBuy: false, price: 500, also: { material: "slime", count: 3 }, label: "Buy a Mortar Turret for 500 and 3 slime. Not enough slime" });
    expect(upgradeFor(viewWith(slime(3)), "mortarTurret")).toMatchObject({ canBuy: true, label: "Buy a Mortar Turret for 500 and 3 slime" });
    expect(upgradeFor(viewWith({ ...slime(0), tech: { ...none, mortarTurret: 1 } }), "mortarTurret")).toMatchObject({ canBuy: true, price: 575, also: null, label: "Buy another Mortar Turret for 575" });
  });

  test.each([
    ["mortarTurret", 11, "Mortar Turret"],
    ["boltThrower", 14, "Bolt Thrower"],
    ["crowRattle", 18, "Crow Rattle"],
  ] as const)("the %s is sold from day %i, and says so before", (tech, day, name) => {
    const rich = { money: 9999, materials: { slime: 3, feathers: 3, shell: 3 } };

    // Until its day it is a grey shape, which keeps its name to itself.
    expect(upgradeFor(viewWith({ ...rich, day: day - 1 }), tech)).toMatchObject({ isSold: false, canBuy: false, soldFrom: day, label: `Sold from day ${day}` });
    expect(upgradeFor(viewWith({ ...rich, day }), tech)).toMatchObject({ isSold: true, canBuy: true });
    expect(upgradeFor(viewWith({ ...rich, day }), tech).label).toContain(name);
  });

  test("kinds not sold yet stand as shapes with the day each comes, the soonest first, and none once all are sold", () => {
    expect(comingKinds(viewWith({ day: 10 }))).toEqual([{ tech: "mortarTurret", day: 11 }, { tech: "boltThrower", day: 14 }, { tech: "crowRattle", day: 18 }]);
    expect(comingKinds(viewWith({ day: 14 }))).toEqual([{ tech: "crowRattle", day: 18 }]);
    expect(comingKinds(viewWith({ day: 18 }))).toEqual([]);
  });

  test("on the morning a kind is first sold the shop names it, and on no other morning", () => {
    expect([11, 14, 18].map((day) => newInShop(viewWith({ day })))).toEqual(["New in the shop: the mortar turret.", "New in the shop: the bolt thrower.", "New in the shop: the crow rattle."]);
    expect([1, 10, 12, 15, 19].map((day) => newInShop(viewWith({ day })))).toEqual([null, null, null, null, null]);
  });

  test("the notice board keeps that line for the day, with what the kind is for and what it cannot do", () => {
    expect(shopNotice(viewWith({ day: 14, phase: "day" }))).toEqual({
      title: "New in the shop: the bolt thrower.",
      detail: "Shoots beetles and spitters through armor. Cannot aim at slugs or crows.",
      day: 14,
      phase: "morning",
    });
    expect(shopNotice(viewWith({ day: 15 }))).toBeNull();
  });

  test("a server one release behind brings no news of a kind it does not count", () => {
    const { boltThrower: _, ...older } = none;

    expect(newInShop({ ...viewWith({ day: 14 }), tech: older as Farm["tech"] })).toBeNull();
  });

  test("a server one release behind has no shape for a kind it does not count", () => {
    const { mortarTurret: _, ...older } = none;

    expect(comingKinds({ ...viewWith({ day: 1 }), tech: older as Farm["tech"] }).map(({ tech }) => tech)).toEqual(["boltThrower", "crowRattle"]);
  });

  test("the shelf has a row for every kind, the turrets first: they are what a farm keeps buying", () => {
    expect([...SHELF].sort()).toEqual(Object.keys(TECH).sort());
    expect(SHELF.slice(0, 4)).toEqual(Object.values(TURRET_ITEMS));
  });

  test("every kind of turret says in one line what it is for and in a second what it cannot do, with the rules' numbers", () => {
    for (const tech of Object.values(TURRET_ITEMS)) {
      const [does, cannot, ...more] = aboutOf(tech);

      expect(does).toBe(DOES[tech]);
      expect(cannot).toMatch(/^Cannot /);
      expect(more).toEqual([]);
      // Short enough for one line of its card each, in the narrowest window the game is made for.
      for (const line of [does, cannot]) expect(line?.length).toBeLessThanOrEqual(44);
    }
    expect(aboutOf("mortarTurret")).toEqual([`Shells a pack of ${MORTAR_TURRET.pack} or more.`, `Cannot hit crows, or anything within ${MORTAR_TURRET.nearest} m.`]);
    expect(aboutOf("bigCan")).toEqual([DOES.bigCan]);
  });

  test("a kind the server does not count is not offered: a server one release behind would not understand the order", () => {
    const { mortarTurret: _, ...older } = none;
    const view = { ...viewWith({ money: 9999, materials: { slime: 3, feathers: 0, shell: 0 } }), tech: older as Farm["tech"] };

    expect(upgradeFor(view, "mortarTurret")).toMatchObject({ isKnown: false, isSold: false, canBuy: false });
    expect(upgradeFor(view, "turret")).toMatchObject({ isKnown: true, isSold: true, canBuy: true });
  });

  test("each has a picture the game already has", () => {
    expect(Object.keys(PICTURES).sort()).toEqual(Object.keys(TECH).sort());
  });

  test("warns that the turret does not see crows", () => {
    expect(CANNOT.turret).toContain("crows");
  });
});
