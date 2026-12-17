import { describe, expect, test } from "vitest";
import { viewOf } from "../../shared/snapshot";
import { type Farm, NO_CROPS, NO_DISHES, type Player } from "../../shared/state";
import { testWorld } from "../../shared/testWorld";
import { orderStillNeeds, takenFromOrder } from "./recipe";

const order = { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
const viewWith = (farm: Partial<Farm> = {}, one: Partial<Player> = {}) =>
  viewOf(testWorld({ farm: { order, crops: { ...NO_CROPS, carrot: 4 }, ...farm }, one }), 0);

describe("crops the order still needs", () => {
  test("are the ingredients of every dish that nobody has started", () => {
    expect(orderStillNeeds(viewWith())).toEqual({ carrot: 2, tomato: 0, pumpkin: 0, mushroom: 0 });
    expect(orderStillNeeds(viewWith({ order: { soup: 2, sauce: 1, pie: 1, stew: 0, skillet: 0, feast: 0 } }))).toEqual({ carrot: 5, tomato: 2, pumpkin: 1, mushroom: 0 });
  });

  test("leave out dishes that are chopped, cooking or handed over, because those have theirs", () => {
    expect(orderStillNeeds(viewWith({ crate: { ...NO_DISHES, soup: 1 } }))).toEqual(NO_CROPS);
    expect(orderStillNeeds(viewWith({}, { chopping: { dish: "soup", seconds: 1 } }))).toEqual(NO_CROPS);
  });

  test("are none once the day is over, because the van has left", () => {
    expect(orderStillNeeds(viewWith({ phase: "dusk" }))).toEqual(NO_CROPS);
  });
});

describe("crafting against the order", () => {
  test("names the crops that would be missing afterwards", () => {
    expect(takenFromOrder(viewWith(), "crossbow")).toEqual([{ crop: "carrot", needed: 2, left: 0 }]);
    expect(takenFromOrder(viewWith({ crops: { ...NO_CROPS, carrot: 5 } }), "crossbow")).toEqual([{ crop: "carrot", needed: 2, left: 1 }]);
  });

  test("is no problem while enough is left, or when it costs other crops", () => {
    expect(takenFromOrder(viewWith({ crops: { ...NO_CROPS, carrot: 6 } }), "crossbow")).toEqual([]);
    expect(takenFromOrder(viewWith({ crops: { carrot: 2, tomato: 0, pumpkin: 1, mushroom: 0 } }), "wall")).toEqual([]);
  });

  test("is not worth a warning when it cannot be made anyway", () => {
    expect(takenFromOrder(viewWith({ crops: { ...NO_CROPS, carrot: 3 } }), "crossbow")).toEqual([]);
  });
});
