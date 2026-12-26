import { describe, expect, test } from "vitest";
import { NO_DISHES } from "../../../shared/state";
import { HOP_SECONDS } from "./hop";
import { LOAD_SECONDS } from "./van";
import { loadWait, restock } from "./crate";

describe("what lies in the crate", () => {
  test("shows every dish handed over before joining", () => {
    expect([...restock([], { soup: 2, sauce: 0, pie: 1, stew: 0, skillet: 0, feast: 0 })].sort()).toEqual(["pie", "soup", "soup"]);
  });

  test("puts a new dish on top and leaves the others where they are", () => {
    expect(restock(["pie", "soup"], { soup: 2, sauce: 0, pie: 1, stew: 0, skillet: 0, feast: 0 })).toEqual(["pie", "soup", "soup"]);
  });

  test("returns the same list when nothing was handed over", () => {
    const dishes = ["pie", "soup"] as const;
    expect(restock(dishes, { soup: 1, sauce: 0, pie: 1, stew: 0, skillet: 0, feast: 0 })).toBe(dishes);
  });

  test("is empty once the van has taken everything", () => {
    expect(restock(["pie", "soup"], NO_DISHES)).toEqual([]);
  });

  test("shows every dish, however many were handed over, since every one is paid for", () => {
    expect(restock([], { soup: 40, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 })).toHaveLength(40);
    const twelve = restock([], { soup: 12, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 });
    expect(restock(twelve, { soup: 12, sauce: 0, pie: 1, stew: 0, skillet: 0, feast: 0 })).toEqual([...twelve, "pie"]);
  });

  test("goes into the van before it drives off, however big the pile", () => {
    for (const count of [1, 12, 40, 200]) expect(loadWait(count - 1, count) + HOP_SECONDS / 0.6).toBeLessThanOrEqual(LOAD_SECONDS);
    expect(loadWait(1, 12)).toBeCloseTo(0.09);
  });
});
