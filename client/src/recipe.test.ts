import { describe, expect, test } from "vitest";
import { viewOf } from "../../shared/snapshot";
import { type Farm, NO_CROPS, NO_DISHES, type Player } from "../../shared/state";
import { testWorld } from "../../shared/testWorld";
import { dishesOnOffer, nextDish, orderStillNeeds, SOWABLES, takenFromOrder } from "./recipe";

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

describe("the dishes the board offers", () => {
  const west = { south: false, east: false, west: true, north: false };

  test("are the ones on the menu by now, so new dishes come one at a time", () => {
    expect(dishesOnOffer(viewWith({ crops: NO_CROPS }))).toEqual(["soup"]);
    expect(dishesOnOffer(viewWith({ crops: NO_CROPS, day: 7 }))).toEqual(["soup", "sauce", "pie", "stew"]);
  });

  test("leave out mushroom dishes until the woodland is bought", () => {
    expect(dishesOnOffer(viewWith({ crops: NO_CROPS, day: 12 }))).not.toContain("skillet");
    expect(dishesOnOffer(viewWith({ crops: NO_CROPS, day: 12, land: west }))).toEqual(["soup", "sauce", "pie", "stew", "skillet", "feast"]);
  });

  test("always hold what today's order wants and what can be made right now", () => {
    expect(dishesOnOffer(viewWith({ crops: NO_CROPS, order: { ...order, pie: 1 } }))).toEqual(["soup", "pie"]);
    expect(dishesOnOffer(viewWith({ crops: { ...NO_CROPS, tomato: 2 } }))).toEqual(["soup", "sauce"]);
  });

  test("are what Q goes through, and around again", () => {
    const view = viewWith({ crops: NO_CROPS, day: 5 });

    expect(nextDish("soup", view)).toBe("sauce");
    expect(nextDish("stew", view)).toBe("soup");
    expect(nextDish("feast", view)).toBe("soup");
  });
});

test("mushrooms are never sown, so key 1 has no packet for them", () => {
  expect(SOWABLES).toEqual(["carrot", "tomato", "pumpkin", "marigold", "thornbush", "puffball", "compost"]);
});
