import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_DISHES } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { newsFor } from "./news";

const order = { soup: 1, sauce: 0, pie: 0 };
const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { order, ...farm } }), 0);

describe("the van's arrival", () => {
  test("celebrates a tip", () => {
    expect(newsFor({ type: "vanArrived", paid: 20, tip: 4 }, viewWith())).toEqual({
      title: "Tip: 4",
      detail: "The van paid 20, plus 4 for a full order on time.",
      party: true,
    });
  });

  test("without a tip says what was paid, or that the rush is on", () => {
    expect(newsFor({ type: "vanArrived", paid: 20, tip: 0 }, viewWith())).toMatchObject({ detail: "It paid 20. The rest is worth less every second.", party: false });
    expect(newsFor({ type: "vanArrived", paid: 0, tip: 0 }, viewWith())).toMatchObject({ title: "The van is here", detail: "Dishes are worth less every second now." });
  });
});

describe("handing over a dish", () => {
  const event = { type: "delivered", slot: 0, dish: "soup", paid: 0 } as const;

  test("is news only when it completes the order", () => {
    expect(newsFor(event, viewWith({ crate: { ...NO_DISHES, soup: 1 } }))).toMatchObject({ title: "Full order!" });
    expect(newsFor(event, viewWith({ order: { ...order, soup: 2 }, crate: { ...NO_DISHES, soup: 1 } }))).toBeNull();
    expect(newsFor(event, viewWith({ crate: { ...NO_DISHES, soup: 2 } }))).toBeNull();
  });

  test("promises the tip only while the van is still on its way", () => {
    const crate = { ...NO_DISHES, soup: 1 };
    expect(newsFor(event, viewWith({ crate }))?.detail).toBe("A tip of 4 is waiting when the van comes.");
    expect(newsFor(event, viewWith({ crate, secondsLeft: 40 }))?.detail).toBe("Late, but it still counts.");
  });
});

describe("the van leaving", () => {
  test("celebrates a raise with the new total", () => {
    expect(newsFor({ type: "vanLeft", orderMet: true, raised: true }, viewWith({ raises: 2 }))).toEqual({
      title: "Pay raise!",
      detail: "Every dish now pays 20% more, for good.",
      party: true,
    });
  });

  test("tells a pair where the streak stands, and stays kind after a miss", () => {
    expect(newsFor({ type: "vanLeft", orderMet: true, raised: false }, viewWith({ streak: 2 }))?.detail).toBe("1 more full order for a raise.");
    expect(newsFor({ type: "vanLeft", orderMet: false, raised: false }, viewWith())).toMatchObject({ title: "The van left without the full order", party: false });
  });
});

test("everything else stays quiet", () => {
  expect(newsFor({ type: "done", stove: 0 }, viewWith())).toBeNull();
});
