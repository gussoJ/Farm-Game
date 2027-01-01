import { expect, test } from "vitest";
import { countToward, goldenSeedCard, storeCard } from "./purse";

test("money counts up over many frames and lands exactly on the amount", () => {
  let shown = 30;
  const seen = [shown];
  for (let frame = 0; frame < 120; frame += 1) {
    shown = countToward(shown, 72, 1 / 60);
    seen.push(shown);
  }
  expect(shown).toBe(72);
  expect(seen.every((value, index) => index === 0 || value >= (seen[index - 1] ?? 0))).toBe(true);
  expect(seen.filter((value) => value > 30 && value < 72).length).toBeGreaterThan(10);
});

test("it counts down the same way after spending, and never passes the amount", () => {
  let shown = 100;
  for (let frame = 0; frame < 120; frame += 1) {
    shown = countToward(shown, 4, 1 / 60);
    expect(shown).toBeGreaterThanOrEqual(4);
  }
  expect(shown).toBe(4);
});

test("a long gap between frames does not overshoot", () => {
  expect(countToward(0, 10, 60)).toBe(10);
});

test("a store's hover card says what it is for, and what its stars count once there are good or golden ones", () => {
  expect(storeCard("carrot", { good: 0, golden: 0 })).toBe("Carrots in store, for cooking and crafting");
  expect(storeCard("tomato", { good: 2, golden: 1 })).toBe("Tomatoes in store: 2 good, 1 golden");
});

test("the golden seeds' card counts each kind there is, and says what they are for", () => {
  expect(goldenSeedCard({ carrot: 2, tomato: 0, pumpkin: 1, mushroom: 0 })).toBe("Golden seeds: 2 carrot, 1 pumpkin. They ripen golden on any soil");
});
