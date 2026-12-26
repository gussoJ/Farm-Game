import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_DISHES, type Special } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { DISHES, SPECIAL } from "../../../shared/tuning";
import { choiceLabel, customerOrder, customerPicture, orderChoices, WISH_PICTURES } from "./orderChoice";

const regular = { ...NO_DISHES, soup: 2 };
const wanted = { ...NO_DISHES, soup: 1, sauce: 1 };
const special: Special = { customer: "Mrs Pennywhistle", wish: "fine", order: wanted, gift: { kind: "seeds", seed: "puffball", count: 4 }, spoiled: false };
const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", order: regular, ...farm } }), 0);

test("a morning without a customer has the one order, and nothing to choose", () => {
  expect(orderChoices(viewWith())).toEqual([{ special: false, chosen: true, dishes: ["soup", "soup"], pays: 2 * DISHES.soup.price }]);
});

test("a customer's order stands beside the regular one, with its wish, half again the pay, and the gift", () => {
  const [usual, theirs] = orderChoices(viewWith({ special }));
  const worth = DISHES.soup.price + DISHES.sauce.price;

  expect(usual).toMatchObject({ special: false, chosen: true, dishes: ["soup", "soup"] });
  expect(theirs).toEqual({ special: true, chosen: false, dishes: ["soup", "sauce"], pays: worth * SPECIAL.pay, customer: "Mrs Pennywhistle", wish: "fine", gift: special.gift });
});

test("once taken the two orders have changed places, and each card still shows its own", () => {
  const taken = viewWith({ order: wanted, special: { ...special, order: regular }, takingSpecial: true });
  const [usual, theirs] = orderChoices(taken);

  expect(usual).toMatchObject({ special: false, chosen: false, dishes: ["soup", "soup"] });
  expect(theirs).toMatchObject({ special: true, chosen: true, dishes: ["soup", "sauce"] });
});

test("a raise counts toward what both orders pay", () => {
  expect(orderChoices(viewWith({ raises: 1 }))[0]?.pays).toBe(44);
});

test("each card says everything out loud", () => {
  const [usual, theirs] = orderChoices(viewWith({ special }));

  expect(usual && choiceLabel(usual)).toBe("The regular order: 2 Carrot Soup. Pays 40.");
  expect(theirs && choiceLabel(theirs)).toBe("Mrs Pennywhistle's order: 1 Carrot Soup, 1 Tomato Sauce. Every crop good or better. Pays 75, and 4 puffballs to plant.");
});

test("every customer has a face", () => {
  expect(SPECIAL.customers.map(customerPicture)).toEqual(["customer-mrs-pennywhistle", "customer-the-miller", "customer-old-tom", "customer-the-vicar", "customer-granny-oak", "customer-the-schoolteacher"]);
});

describe("the customer's order being cooked", () => {
  const taken = { order: wanted, special: { ...special, order: regular }, takingSpecial: true };

  test("is named on the order, with the wish and the gift, and the regular order has none of it", () => {
    expect(customerOrder(viewWith())).toBeNull();
    expect(customerOrder(viewWith({ special }))).toBeNull();
    expect(customerOrder(viewWith(taken))).toMatchObject({
      title: "Mrs Pennywhistle's order",
      wish: "Every crop good or better",
      gift: "Half again the pay, and 4 puffballs to plant",
      spoiled: false,
    });
  });

  test("says so once the wish cannot come true, and a name that starts small is written as one", () => {
    const spoiled = viewWith({ ...taken, special: { ...taken.special, customer: "the Miller", spoiled: true } });

    expect(customerOrder(spoiled)).toMatchObject({ title: "The Miller's order", wish: "Every crop good or better: missed, so the usual pay", spoiled: true });
  });
});

test("each wish has a picture of its own, none the regular order's van", () => {
  const pictures = Object.values(WISH_PICTURES);

  expect(new Set(pictures).size).toBe(pictures.length);
  expect(pictures).not.toContain("/assets/icons/van.svg");
});
