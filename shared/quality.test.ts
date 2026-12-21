import { expect, test } from "vitest";
import { qualities, spend, staler, store } from "./quality";
import { NO_CROPS, NO_FINE } from "./state";
import { QUALITY } from "./tuning";

const empty = { crops: NO_CROPS, fine: NO_FINE };
const mixed = store(store(store(empty, "carrot", "normal", 2), "carrot", "good", 2), "carrot", "golden", 1);

test("crops are counted by quality, with all of them in `crops`", () => {
  expect(mixed.crops.carrot).toBe(5);
  expect(qualities(mixed, "carrot")).toEqual({ normal: 2, good: 2, golden: 1 });
});

test("the best go first when asked, with their bonus", () => {
  const spent = spend(mixed, "carrot", 2, true);
  expect(qualities(spent, "carrot")).toEqual({ normal: 2, good: 1, golden: 0 });
  expect(spent.bonus).toBeCloseTo(QUALITY.bonus.golden + QUALITY.bonus.good);
});

test("otherwise the plainest go first", () => {
  const spent = spend(mixed, "carrot", 3, false);
  expect(qualities(spent, "carrot")).toEqual({ normal: 0, good: 1, golden: 1 });
  expect(spent.bonus).toBeCloseTo(QUALITY.bonus.good);
});

test("a ripe crop left in the field loses one step a day", () => {
  expect(staler("golden")).toBe("good");
  expect(staler("good")).toBe("normal");
  expect(staler("normal")).toBe("normal");
});
