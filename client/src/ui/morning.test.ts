import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TILE, type Farm, NO_CROPS } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { CROPS, CROWS_FROM_DAY, DISH_FROM_DAY } from "../../../shared/tuning";
import { crowsSoon, dishSoon } from "./morning";

const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", crops: NO_CROPS, ...farm } }), 0);
const lastTomatoDay = DISH_FROM_DAY.sauce - CROPS.tomato.days;

describe("the dish that joins the orders next", () => {
  test("is announced with the last day its crop can be planted in time", () => {
    expect(dishSoon(viewWith({ day: 1 }))).toBe(`Tomato Sauce joins the orders on day ${DISH_FROM_DAY.sauce}. Plant 2 tomatoes by day ${lastTomatoDay} to be ready.`);
    expect(dishSoon(viewWith({ day: lastTomatoDay }))).toBe(`Tomato Sauce joins the orders on day ${DISH_FROM_DAY.sauce}. Plant 2 tomatoes today to be ready.`);
    expect(dishSoon(viewWith({ day: lastTomatoDay + 1 }))).toContain("Plant 2 tomatoes as soon as you can.");
  });

  test("moves on to the next dish once enough is planted or in store", () => {
    const tomato = { ...EMPTY_TILE, crop: "tomato" } as const;
    expect(dishSoon(viewWith({ day: 2, tiles: [tomato, tomato] }))).toContain("Pumpkin Pie joins the orders");
    expect(dishSoon(viewWith({ day: 2, tiles: [tomato], crops: { ...NO_CROPS, tomato: 1 } }))).toContain("Plant 1 pumpkin");
    expect(dishSoon(viewWith({ day: 2, crops: { ...NO_CROPS, tomato: 2, pumpkin: 1 } }))).toBeNull();
  });

  test("is silent once every dish is on the menu", () => {
    expect(dishSoon(viewWith({ day: DISH_FROM_DAY.pie }))).toBeNull();
  });
});

test("crows are announced the day before and on the first day they come, and never again", () => {
  expect(crowsSoon({ day: CROWS_FROM_DAY - 2 })).toBeNull();
  expect(crowsSoon({ day: CROWS_FROM_DAY - 1 })).toContain(`From day ${CROWS_FROM_DAY} on`);
  expect(crowsSoon({ day: CROWS_FROM_DAY })).toBe("Crows come from tonight on. They fly over walls, and turrets cannot hit them.");
  expect(crowsSoon({ day: CROWS_FROM_DAY + 1 })).toBeNull();
});
