import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_DISHES } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { LAND_BRINGS } from "./does";
import { newsFor } from "./news";

const order = { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { order, ...farm } }), 0);

describe("the van's arrival", () => {
  test("celebrates a tip", () => {
    expect(newsFor({ type: "vanArrived", paid: 20, tip: 4 }, viewWith(), 0)).toEqual({
      title: "Tip: 4",
      detail: "The van paid 20, plus 4 for a full order on time.",
      party: true,
    });
  });

  test("without a tip says what was paid, or that the rush is on", () => {
    expect(newsFor({ type: "vanArrived", paid: 20, tip: 0 }, viewWith(), 0)).toMatchObject({ detail: "It paid 20. The rest is worth less every second.", party: false });
    expect(newsFor({ type: "vanArrived", paid: 0, tip: 0 }, viewWith(), 0)).toMatchObject({ title: "The van is here", detail: "Dishes are worth less every second now." });
  });
});

describe("handing over a dish", () => {
  const event = { type: "delivered", slot: 0, dish: "soup", paid: 0, worth: 20 } as const;

  test("is news only when it completes the order", () => {
    expect(newsFor(event, viewWith({ crate: { ...NO_DISHES, soup: 1 } }), 0)).toMatchObject({ title: "Full order!" });
    expect(newsFor(event, viewWith({ order: { ...order, soup: 2 }, crate: { ...NO_DISHES, soup: 1 } }), 0)).toBeNull();
    expect(newsFor(event, viewWith({ crate: { ...NO_DISHES, soup: 2 } }), 0)).toBeNull();
  });

  test("promises the tip only while the van is still on its way", () => {
    const crate = { ...NO_DISHES, soup: 1 };
    expect(newsFor(event, viewWith({ crate }), 0)?.detail).toBe("A tip of 4 is waiting when the van comes.");
    expect(newsFor(event, viewWith({ crate, secondsLeft: 40 }), 0)?.detail).toBe("Late, but it still counts.");
  });
});

describe("the van leaving", () => {
  test("celebrates a raise with the new total", () => {
    expect(newsFor({ type: "vanLeft", orderMet: true, raised: true }, viewWith({ raises: 2 }), 0)).toEqual({
      title: "Pay raise!",
      detail: "Every dish now pays 20% more, for good.",
      party: true,
    });
  });

  test("tells a pair where the streak stands, and stays kind after a miss", () => {
    expect(newsFor({ type: "vanLeft", orderMet: true, raised: false }, viewWith({ streak: 2 }), 0)?.detail).toBe("1 more for a raise.");
    expect(newsFor({ type: "vanLeft", orderMet: false, raised: false }, viewWith(), 0)).toMatchObject({ title: "The van left without the full order", party: false });
  });
});

test("a new weapon is news for the one who made it, since it is theirs alone; a wall is not", () => {
  const crafted = { type: "crafted", slot: 1, recipe: "crossbow", level: 1 } as const;
  expect(newsFor(crafted, viewWith(), 1)).toMatchObject({ title: "You have a Carrot Crossbow!", detail: "It is yours. Press 3 to switch weapons." });
  expect(newsFor({ ...crafted, level: 2 }, viewWith(), 1)).toMatchObject({ title: "Carrot Crossbow, level 2", detail: "Reloads faster and hits harder." });
  expect(newsFor({ ...crafted, recipe: "blunderbuss", level: 3 }, viewWith(), 1)?.detail).toBe("Reloads faster and staggers up close.");
  expect(newsFor(crafted, viewWith(), 0)).toBeNull();
  expect(newsFor({ ...crafted, recipe: "wall" }, viewWith(), 1)).toBeNull();
});

describe("the Pink Wobbler", () => {
  const at = { x: 0, z: 0 } as const;
  const found = { type: "rareFound", slot: 0, drop: "wobbler", level: 1, left: false, ...at } as const;

  test("falling is news for both, with the two ways to have it: it may lie beyond the fence, where nobody can walk", () => {
    const news = { title: "A pest dropped something rare!", detail: "Walk over it, or be the nearest to it at dawn.", party: false };

    expect([0, 1].map((self) => newsFor({ type: "rareDropped", drop: "wobbler", ...at }, viewWith(), self as 0 | 1))).toEqual([news, news]);
  });

  test("found, tells its finder how to use it and the partner whose it is", () => {
    expect(newsFor(found, viewWith(), 0)).toEqual({ title: "You found the Pink Wobbler!", detail: "It is yours. Press 3 to hold it, and swing it at whatever is close.", party: true });
    expect(newsFor(found, viewWith(), 1)).toEqual({ title: "One found the Pink Wobbler!", detail: "Only One can swing it.", party: false });
  });

  test("shared out at dawn is told by the morning's own line, and not a second time over it", () => {
    expect(newsFor({ ...found, left: true }, viewWith(), 0)).toBeNull();
  });

  test("found again, says what the level brings", () => {
    expect(newsFor({ ...found, level: 2 }, viewWith(), 0)).toEqual({ title: "Pink Wobbler, level 2", detail: "Hits harder.", party: true });
    expect(newsFor({ ...found, level: 3 }, viewWith(), 0)?.detail).toBe("Swings faster and hits harder.");
    expect(newsFor({ ...found, level: 3 }, viewWith(), 1)).toEqual({ title: "One found another Pink Wobbler", detail: "Theirs is level 3 now.", party: false });
  });
});

describe("a crate with a ribbon", () => {
  const at = { x: 0, z: 0 } as const;
  const found = { type: "rareFound", slot: 0, drop: "ribbonCrate", thing: "chickenSuit", left: false, ...at } as const;

  test("is news for both when it falls, and nobody takes it for the weapon", () => {
    const news = { title: "A pest left a crate with a pink ribbon!", detail: "Walk over it to open it, or be the nearest to it at dawn.", party: false, icon: "ribbonCrate" };

    expect([0, 1].map((self) => newsFor({ type: "rareDropped", drop: "ribbonCrate", ...at }, viewWith(), self as 0 | 1))).toEqual([news, news]);
  });

  test("opened, tells both what was in it and whose alone it is, and its finder where to put it on", () => {
    expect(newsFor(found, viewWith(), 0)).toEqual({ title: "One found the chicken suit.", detail: "Only One can wear it. The mirror on the notice board has it.", party: true, icon: "chickenSuit" });
    expect(newsFor(found, viewWith(), 1)).toEqual({ title: "One found the chicken suit.", detail: "Only One can wear it.", party: false, icon: "chickenSuit" });
    expect(newsFor({ ...found, thing: "fallenTrousers" }, viewWith(), 1)?.detail).toBe("Only One can wear them.");
  });

  test("shared out at dawn is told by the morning's own line", () => {
    expect(newsFor({ ...found, left: true }, viewWith(), 0)).toBeNull();
  });
});

test("everything else stays quiet", () => {
  expect(newsFor({ type: "done", stove: 0 }, viewWith(), 0)).toBeNull();
});

describe("phase 4's moments", () => {
  test("land bought is a celebration, with what it brings", () => {
    expect(newsFor({ type: "boughtLand", slot: 1, land: "west" }, viewWith(), 0)).toEqual({ title: "The West Woodland is yours!", detail: LAND_BRINGS.west, party: true });
  });

  test("a customer's wish come true names the customer, the extra pay and the gift", () => {
    const special = { customer: "the Miller", wish: "fine", order, gift: { kind: "seeds", seed: "puffball", count: 4 }, spoiled: false } as const;

    expect(newsFor({ type: "gifted", gift: special.gift, paid: 30 }, viewWith({ special, takingSpecial: true }), 0)).toEqual({
      title: "The Miller is delighted",
      detail: "30 more, and 4 puffballs to plant.",
      party: true,
    });
  });

  test("a glue trap or shell wall made is news only to its maker, who is told where it is", () => {
    expect(newsFor({ type: "madeGadget", slot: 0, gadget: "glueTrap" }, viewWith(), 0)).toEqual({ title: "A Glue Trap is ready", detail: "Press 4 to place it.", party: false });
    expect(newsFor({ type: "madeGadget", slot: 1, gadget: "glueTrap" }, viewWith(), 0)).toBeNull();
  });
});

test("a golden seed is news for both, and says what it is for", () => {
  expect(newsFor({ type: "goldenSeed", crop: "pumpkin", x: 0, z: 0 }, viewWith(), 1)).toEqual({
    title: "A golden pumpkin seed!",
    detail: "Plant it like any other. It ripens golden on any soil.",
    party: false,
    icon: "seeds-pumpkin",
  });
});

test("a gold sack that burst is news for both, and says what was in it", () => {
  expect(newsFor({ type: "sackBurst", material: "slime", x: 0, z: 0 }, viewWith(), 1)).toEqual({
    title: "2 slime from the gold sack!",
    detail: "It held what the farm has least of.",
    party: false,
    icon: "slime",
  });
});
