import { expect, test } from "vitest";
import { addPurchase, type Purchase, seedFacts } from "./shop";

test("a run of the same purchase is one line that counts up", () => {
  const list = [
    { slot: 1, crop: "tomato", count: 5 },
    { slot: 1, crop: "tomato", count: 1 },
    { slot: 0, crop: "tomato", count: 1 },
  ] as const;

  expect(list.reduce<readonly Purchase[]>(addPurchase, [])).toEqual([
    { slot: 0, crop: "tomato", count: 1 },
    { slot: 1, crop: "tomato", count: 6 },
  ]);
});

test("only the latest few are kept, newest first", () => {
  const crops = ["carrot", "tomato", "pumpkin", "carrot", "tomato"] as const;
  const list = crops.reduce<readonly Purchase[]>((all, crop) => addPurchase(all, { slot: 0, crop, count: 1 }), []);
  expect(list.map(({ crop }) => crop)).toEqual(["tomato", "carrot", "pumpkin"]);
});

test("each seed says how long it grows and which dishes it is for", () => {
  expect(seedFacts("carrot")).toEqual({ grows: "Ripe in 2 days", dishes: ["soup", "pie"] });
  expect(seedFacts("tomato")).toEqual({ grows: "Ripe in 3 days", dishes: ["sauce"] });
});
