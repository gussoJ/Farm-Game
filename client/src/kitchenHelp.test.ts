import { describe, expect, test } from "vitest";
import { viewOf } from "../../shared/snapshot";
import { type Farm, NO_CROPS, NO_SEEDS, NO_DISHES, type Player } from "../../shared/state";
import { playerIn, testWorld } from "../../shared/testWorld";
import { DISHES, KITCHEN, QUALITY } from "../../shared/tuning";
import { promptFor } from "./prompts";
import { nextCrop, stockOf, suggestDish } from "./recipe";

const order = { soup: 1, sauce: 1, pie: 0, stew: 0, skillet: 0, feast: 0 };
const everything = { carrot: 9, tomato: 9, pumpkin: 9, mushroom: 0 };
const at = ({ x, z }: { x: number; z: number }) => ({ x, z: z + 0.9 });

function viewWith(farm: Partial<Farm> = {}, one: Partial<Player> = {}, two: Partial<Player> = {}) {
  return viewOf(testWorld({ farm, one, two }), 0);
}
function prompt(farm: Partial<Farm>, one: Partial<Player>, two: Partial<Player> = {}) {
  const view = viewWith(farm, one, two);
  return promptFor(view, playerIn({ ...testWorld(), players: view.players }, 0), null, suggestDish(view));
}

describe("the suggested recipe", () => {
  test("is the first dish the order still needs", () => {
    expect(suggestDish(viewWith({ order, crops: everything }))).toBe("soup");
    expect(suggestDish(viewWith({ order, crops: everything, crate: { ...NO_DISHES, soup: 1 } }))).toBe("sauce");
  });

  test("counts dishes on the stove, in the partner's hands and on the board as under way", () => {
    expect(suggestDish(viewWith({ order, crops: everything, stoves: [{ dish: "soup", seconds: 3 }, null] }))).toBe("sauce");
    expect(suggestDish(viewWith({ order, crops: everything }, {}, { carrying: { dish: "soup", cooked: true } }))).toBe("sauce");
    expect(suggestDish(viewWith({ order, crops: everything }, {}, { chopping: { dish: "soup", seconds: 1 } }))).toBe("sauce");
  });

  test("skips a needed dish that cannot be made yet, and names it when nothing can", () => {
    expect(suggestDish(viewWith({ order, crops: { ...NO_CROPS, tomato: 2 } }))).toBe("sauce");
    expect(suggestDish(viewWith({ order, crops: NO_CROPS }))).toBe("soup");
  });

  test("is whatever pays best once the order is covered", () => {
    expect(suggestDish(viewWith({ order: NO_DISHES, crops: everything }))).toBe("pie");
  });
});

describe("switching seeds", () => {
  test("goes through the kinds you have and skips the ones you have run out of", () => {
    const stock = { seeds: { ...NO_SEEDS, carrot: 3, pumpkin: 1 }, compost: 0 };

    expect(nextCrop("carrot", stock)).toBe("pumpkin");
    expect(nextCrop("pumpkin", stock)).toBe("carrot");
  });

  test("goes on to defensive plants and compost, and back with the wheel", () => {
    const stock = { seeds: { ...NO_SEEDS, carrot: 3, thornbush: 2 }, compost: 1 };

    expect(nextCrop("carrot", stock)).toBe("thornbush");
    expect(nextCrop("thornbush", stock)).toBe("compost");
    expect(nextCrop("compost", stock)).toBe("carrot");
    expect(nextCrop("carrot", stock, -1)).toBe("compost");
  });

  test("stays put when there is nothing else to switch to", () => {
    expect(nextCrop("carrot", { seeds: { ...NO_SEEDS, carrot: 3 }, compost: 0 })).toBe("carrot");
    expect(nextCrop("tomato", { seeds: NO_SEEDS, compost: 0 })).toBe("tomato");
  });
});

describe("prompts", () => {
  test("explain what is missing instead of staying silent", () => {
    expect(prompt({ order, crops: NO_CROPS }, at(KITCHEN.board))).toMatchObject({ text: "Carrot Soup needs 2 carrots", usable: false });
    expect(prompt({ order, crops: everything }, at(KITCHEN.board), { chopping: { dish: "pie", seconds: 1 } })?.text).toBe(
      "The cutting board is in use",
    );
    const busy = [{ dish: "soup", seconds: 1 }, { dish: "soup", seconds: 1 }] as const;
    const middle = { x: (KITCHEN.stoves[0].x + KITCHEN.stoves[1].x) / 2, z: KITCHEN.stoves[0].z + 0.9 };
    expect(prompt({ stoves: busy }, { ...middle, carrying: { dish: "soup", cooked: false } })?.text).toBe("Both stoves are busy");
  });

  test("name the dish, say when to hold, show progress, and stand at the board", () => {
    expect(prompt({ order, crops: everything }, at(KITCHEN.board))).toEqual({
      text: "Chop for Carrot Soup",
      hold: true,
      usable: true,
      progress: 0,
      at: KITCHEN.board,
    });
    expect(prompt({}, { ...at(KITCHEN.board), chopping: { dish: "pie", seconds: 1.5 } })?.progress).toBe(0.5);
    expect(prompt({ stoves: [{ dish: "pie", seconds: 13 }, null] }, at(KITCHEN.stoves[0]))?.text).toBe("Take the Pumpkin Pie");
  });

  test("say what a dish put in the crate now earns, quality included", () => {
    const inHand = { ...at(KITCHEN.crate), carrying: { dish: "soup", cooked: true } } as const;
    const fine = { ...inHand, carrying: { ...inHand.carrying, bonus: QUALITY.bonus.good } };
    expect(prompt({}, inHand)?.text).toBe(`Put it in the crate: ${DISHES.soup.price} when the van comes`);
    expect(prompt({}, fine)?.text).toBe(`Put it in the crate: ${Math.round(DISHES.soup.price * (1 + QUALITY.bonus.good))} when the van comes`);
    expect(prompt({ secondsLeft: 45 }, inHand)?.text).toBe("Hand it over for 15");
    expect(prompt({ secondsLeft: 45, order: { ...NO_DISHES, soup: 1 }, crate: { ...NO_DISHES, soup: 1 } }, inHand)?.text).toBe("Hand it over for 15");
  });
});

test("golden seeds count among the seeds in hand, so key 1 finds them with no plain ones left", () => {
  const stock = { seeds: { ...NO_SEEDS, carrot: 2 }, compost: 0, goldenSeeds: { carrot: 1, tomato: 2, pumpkin: 0, mushroom: 0 } };

  expect([stockOf("carrot", stock), stockOf("tomato", stock), stockOf("marigold", stock)]).toEqual([3, 2, 0]);
  expect(nextCrop("carrot", stock)).toBe("tomato");
});
