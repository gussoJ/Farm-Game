import { describe, expect, test } from "vitest";
import { EMPTY_TREE, type Tree } from "../../../shared/skills";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_DISHES, seatFarm } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { LAND_BRINGS } from "./does";
import { newsFor, skillNews } from "./news";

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

describe("skill trees that changed", () => {
  const grit = (steps: number): Tree => ({ ...EMPTY_TREE, ranks: { ...EMPTY_TREE.ranks, grit: steps } });
  /** Round 10 as the second seat's own client holds it. */
  const mine = (own: Tree, partners: Tree, farm: Partial<Farm> = {}) => seatFarm(viewWith({ phase: "morning", day: 10, skills: [partners, own], ...farm }), 1);

  test("a partner who took points back is named with the price, in one line", () => {
    expect(skillNews(mine(EMPTY_TREE, grit(4)), mine(EMPTY_TREE, grit(1)), 1)).toMatchObject({ title: "One rebuilt their skills: 45", party: false });
  });

  test("a partner who only spends, and what the player did alone, are no news", () => {
    expect(skillNews(mine(EMPTY_TREE, grit(1)), mine(EMPTY_TREE, grit(4)), 1)).toBeNull();
    expect(skillNews(mine(grit(4), EMPTY_TREE), mine(EMPTY_TREE, EMPTY_TREE), 1)).toBeNull();
    expect(skillNews(mine(grit(4), grit(2)), mine(grit(4), grit(2), { money: 3 }), 1)).toBeNull();
  });

  test("a tree that dawn emptied is said to its own player, and not as something the partner paid for", () => {
    const night = { phase: "night" } as const;

    expect(skillNews(mine(grit(4), EMPTY_TREE, night), mine(EMPTY_TREE, EMPTY_TREE), 1)).toMatchObject({ title: "Your skill points are free again" });
    expect(skillNews(mine(EMPTY_TREE, grit(4), night), mine(EMPTY_TREE, EMPTY_TREE), 1)).toBeNull();
    expect(skillNews(mine(EMPTY_TREE, EMPTY_TREE, night), mine(EMPTY_TREE, EMPTY_TREE), 1)).toBeNull();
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
