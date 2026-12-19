import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NOTHING_FITTED, NOTHING_WORN } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { BLUEPRINTS, GEAR } from "../../../shared/tuning";
import { blueprintOffer, gearOffer, holdersOnShelf, wearers } from "./wares";

const rich = { money: 999, materials: { slime: 9, feathers: 9, shell: 9 } };
const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", ...rich, ...farm } }), 0);

describe("a blueprint in the shop", () => {
  test("is for sale until the farm owns it, and says what is missing when it cannot be paid", () => {
    expect(blueprintOffer(viewWith(), "rapid")).toMatchObject({ state: "buy", canBuy: true, short: 0, label: "Buy the Rapid Fire blueprint for 90 and 2 feathers" });
    expect(blueprintOffer(viewWith({ money: BLUEPRINTS.rapid.price - 30 }), "rapid")).toMatchObject({ canBuy: false, short: 30, label: "Buy the Rapid Fire blueprint for 90 and 2 feathers. Not enough money" });
    expect(blueprintOffer(viewWith({ materials: { slime: 0, feathers: 1, shell: 0 } }), "rapid")).toMatchObject({ canBuy: false, short: 0, label: "Buy the Rapid Fire blueprint for 90 and 2 feathers. Not enough feathers" });
  });

  test("once owned is fitted or can be, but only in the morning", () => {
    const owned = { blueprints: ["rapid", "marker"] as const, fitted: { ...NOTHING_FITTED, shooter: "rapid" } as const };

    expect(blueprintOffer(viewWith(owned), "rapid")).toMatchObject({ state: "chosen", label: "Rapid Fire, fitted to the Seed Shooter" });
    expect(blueprintOffer(viewWith(owned), "marker")).toMatchObject({ state: "choose", label: "Fit Marker Seeds to the Seed Shooter" });
    expect(blueprintOffer(viewWith({ ...owned, phase: "day" }), "marker")).toMatchObject({ state: "owned", label: "Marker Seeds. Blueprints are changed in the morning" });
  });
});

describe("boots and belts", () => {
  test("are bought once for the farm, and then put on by each player", () => {
    const owned = { gear: ["light", "medic"] as const, worn: { ...NOTHING_WORN, 1: { boots: "light", belt: null } } as const };

    expect(gearOffer(viewWith(), "light", 0)).toMatchObject({ state: "buy", canBuy: true, label: "Buy the Light Boots for 80 and 2 feathers" });
    expect(gearOffer(viewWith({ money: GEAR.light.price - 1 }), "light", 0)).toMatchObject({ canBuy: false, short: 1 });
    expect(gearOffer(viewWith(owned), "light", 0)).toMatchObject({ state: "choose", label: "Put on the Light Boots" });
    expect(gearOffer(viewWith(owned), "light", 1)).toMatchObject({ state: "chosen", label: "You wear the Light Boots" });
    expect(wearers(viewWith(owned), "light")).toEqual([1]);
    expect(wearers(viewWith(owned), "medic")).toEqual([]);
  });
});

test("blueprints are on the shelf only for what the farm has to fit them to", () => {
  expect(holdersOnShelf(viewWith())).toEqual(["shooter", "kitchen", "field"]);
  expect(holdersOnShelf(viewWith({ weapons: { crossbow: 1, mortar: 0, blunderbuss: 2 }, tech: { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 1 } }))).toEqual(["shooter", "crossbow", "blunderbuss", "turret", "kitchen", "field"]);
});
