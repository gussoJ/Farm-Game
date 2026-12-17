import { expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { NO_CROPS, NO_DISHES } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { recipeCards } from "./recipePicker";

const order = { soup: 2, sauce: 1, pie: 0, stew: 0, skillet: 0, feast: 0 };

test("every dish says what it takes, what is in store, and whether it can be made now", () => {
  const view = viewOf(testWorld({ farm: { order, crops: { carrot: 3, tomato: 1, pumpkin: 0, mushroom: 0 } } }), 0);
  const [soup, sauce, pie] = recipeCards(view);

  expect(soup).toEqual({ dish: "soup", possible: true, wanted: 2, needs: [{ crop: "carrot", count: 2, have: 3 }] });
  expect(sauce).toMatchObject({ possible: false, wanted: 1, needs: [{ crop: "tomato", count: 2, have: 1 }] });
  expect(pie).toMatchObject({ possible: false, wanted: 0 });
  expect(pie?.needs.map(({ crop }) => crop)).toEqual(["pumpkin", "carrot"]);
});

test("a dish on the stove or already handed over is no longer wanted", () => {
  const view = viewOf(
    testWorld({ farm: { order, crops: NO_CROPS, crate: { ...NO_DISHES, soup: 2 }, stoves: [{ dish: "sauce", seconds: 1 }, null] } }),
    0,
  );
  expect(recipeCards(view).map(({ wanted }) => wanted)).toEqual([0, 0, 0, 0, 0, 0]);
});
