import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { DISH_IDS } from "../../../shared/economy";
import { BLUEPRINT_DOES, GADGET_DOES, GEAR_DOES, WISH_WORDS } from "./does";
import { storeCard } from "./purse";
import { cardFor, type Dial } from "./stoveDials";

/** A hover card is one line saying what the thing does. */
const MOST_WORDS = 8;
const STAGES = ["empty", "cooking", "done", "warning", "burnt"] as const;

/** Every hover card in the game, by where it is. A new card is added here. */
function everyCard(): readonly (readonly [where: string, words: string])[] {
  const dial = (stage: Dial["stage"]): Dial => ({ stage, label: "12 s", ring: 0 });
  const written = [...readFileSync("client/index.html", "utf8").matchAll(/data-card="([^"]+)"/g)].map((found) => ["index.html", found[1] ?? ""] as const);
  return [
    ...Object.entries({ ...BLUEPRINT_DOES, ...GEAR_DOES, ...GADGET_DOES, ...WISH_WORDS }),
    ["a store", storeCard("pumpkin", { good: 0, golden: 0 })],
    ["a store with fine crops", storeCard("pumpkin", { good: 12, golden: 10 })],
    ...DISH_IDS.flatMap((dish) => STAGES.map((stage) => [`${dish} ${stage}`, cardFor(dish, dial(stage))] as const)),
    ...written,
  ];
}

test("every hover card is one line of at most eight words", () => {
  const cards = everyCard();

  expect(cards.length).toBeGreaterThan(50);
  for (const [where, words] of cards) {
    expect(words.trim().split(/\s+/).length, `${where}: ${words}`).toBeLessThanOrEqual(MOST_WORDS);
    expect(words, where).not.toContain("\n");
  }
});
