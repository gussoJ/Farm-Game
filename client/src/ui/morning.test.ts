import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TILE, type Farm, NO_CROPS } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { CROPS, CROWS_FROM_DAY, DISH_FROM_DAY } from "../../../shared/tuning";
import { crowsSoon, dishSoon, fieldsNow } from "./morning";

const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", crops: NO_CROPS, ...farm } }), 0);
const lastTomatoDay = DISH_FROM_DAY.sauce - CROPS.tomato.days;

describe("the dish that joins the orders next", () => {
  test("is announced with the last day its crop can be planted in time", () => {
    expect(dishSoon(viewWith({ day: 1 }))).toBe(`Tomato Sauce from day ${DISH_FROM_DAY.sauce}. Plant 2 tomatoes by day ${lastTomatoDay}.`);
    expect(dishSoon(viewWith({ day: lastTomatoDay }))).toBe(`Tomato Sauce from day ${DISH_FROM_DAY.sauce}. Plant 2 tomatoes today.`);
    expect(dishSoon(viewWith({ day: lastTomatoDay + 1 }))).toContain("Plant 2 tomatoes now.");
  });

  test("moves on to the next dish once enough is planted or in store", () => {
    const tomato = { ...EMPTY_TILE, crop: "tomato" } as const;
    expect(dishSoon(viewWith({ day: 2, tiles: [tomato, tomato] }))).toContain("Pumpkin Pie from day");
    expect(dishSoon(viewWith({ day: 2, tiles: [tomato], crops: { ...NO_CROPS, tomato: 1 } }))).toContain("Plant 1 pumpkin");
    expect(dishSoon(viewWith({ day: 2, crops: { ...NO_CROPS, tomato: 2, pumpkin: 1, mushroom: 0 } }))).toBeNull();
  });

  test("is silent once every dish is on the menu", () => {
    expect(dishSoon(viewWith({ day: DISH_FROM_DAY.feast }))).toBeNull();
  });
});

test("crows are announced the day before and on the first day they come, and never again", () => {
  expect(crowsSoon({ day: CROWS_FROM_DAY - 2 })).toBeNull();
  expect(crowsSoon({ day: CROWS_FROM_DAY - 1 })).toBe(`Crows from day ${CROWS_FROM_DAY}. They fly over walls.`);
  expect(crowsSoon({ day: CROWS_FROM_DAY })).toBe("Crows from tonight. They fly over walls.");
  expect(crowsSoon({ day: CROWS_FROM_DAY + 1 })).toBeNull();
});

test("the fields get one line, only when some soil is tired", () => {
  const tired = { ...EMPTY_TILE, soil: 0 };
  expect(fieldsNow(viewWith({ tiles: [tired, tired, tired, EMPTY_TILE] }))).toBe("3 tiles are tired");
  expect(fieldsNow(viewWith({ tiles: [tired, EMPTY_TILE] }))).toBe("1 tile is tired");
  expect(fieldsNow(viewWith({ tiles: [EMPTY_TILE] }))).toBeNull();
});
