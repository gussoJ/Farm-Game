import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_OUTFIT, NOTHING_FITTED, type Outfit, seatFarm } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { BLUEPRINTS, GEAR } from "../../../shared/tuning";
import { blueprintOffer, gearOffer, holdersOnShelf } from "./wares";

const rich = { money: 9999, materials: { slime: 9, feathers: 9, shell: 9 } };
const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", ...rich, ...farm } }), 0);
const withOutfit = (outfit: Partial<Outfit>, farm: Partial<Farm> = {}) => viewWith({ ...farm, outfit: { ...NO_OUTFIT, ...outfit } });
/** The first seat's outfit only: the second seat has bought nothing. */
const firstOnly = (outfit: Partial<Outfit>) => withOutfit(outfit, { second: { ...testWorld().farm.second, outfit: NO_OUTFIT } });
const rapid = BLUEPRINTS.rapid;

describe("a weapon's blueprint in the shop", () => {
  test("is for sale until this player owns it, and says what is missing when it cannot be paid", () => {
    const label = `Buy the Rapid Fire blueprint for ${rapid.price} and ${rapid.count} feathers`;

    expect(blueprintOffer(viewWith(), "rapid")).toMatchObject({ state: "buy", canBuy: true, short: 0, label });
    expect(blueprintOffer(viewWith({ money: rapid.price - 30 }), "rapid")).toMatchObject({ canBuy: false, short: 30, label: `${label}. Not enough money` });
    expect(blueprintOffer(viewWith({ materials: { slime: 0, feathers: rapid.count - 1, shell: 0 } }), "rapid")).toMatchObject({ canBuy: false, short: 0, label: `${label}. Not enough feathers` });
  });

  test("once owned is fitted or can be, but only in the morning", () => {
    const owned = { blueprints: ["rapid", "marker"] as const, fitted: { ...NO_OUTFIT.fitted, shooter: "rapid" } as const };

    expect(blueprintOffer(withOutfit(owned), "rapid")).toMatchObject({ state: "chosen", label: "Rapid Fire, fitted to the Seed Shooter" });
    expect(blueprintOffer(withOutfit(owned), "marker")).toMatchObject({ state: "choose", label: "Fit Marker Seeds to the Seed Shooter" });
    expect(blueprintOffer(withOutfit(owned, { phase: "day" }), "marker")).toMatchObject({ state: "owned", label: "Marker Seeds. Blueprints are changed in the morning" });
  });

  test("is not sold while one of the weapon's two is still free at the workbench, and is sold again once the pick is made", () => {
    const owed = withOutfit({}, { weapons: { crossbow: 2, mortar: 1, blunderbuss: 0 } });
    const picked = withOutfit({ blueprints: ["barbed"], fitted: { ...NO_OUTFIT.fitted, crossbow: "barbed" } }, { weapons: { crossbow: 2, mortar: 1, blunderbuss: 0 } });

    expect(blueprintOffer(owed, "twinBolts")).toEqual({ state: "free", canBuy: false, short: 0, label: "Twin Bolts blueprint. Pick one of the two for free at the workbench" });
    expect(blueprintOffer(owed, "barbed").state).toBe("free");
    expect(blueprintOffer(owed, "sticky").state).toBe("buy");
    expect(blueprintOffer(picked, "twinBolts")).toMatchObject({ state: "buy", canBuy: true });
  });

  test("belongs to the player who bought it: the partner still sees it for sale", () => {
    const view = firstOnly({ blueprints: ["rapid"] });

    expect(blueprintOffer(view, "rapid").state).toBe("choose");
    expect(blueprintOffer(seatFarm(view, 1), "rapid").state).toBe("buy");
  });
});

test("the turret's, the kitchen's and the field's blueprints are the farm's, the same for both players", () => {
  const view = viewWith({ blueprints: ["bigPot"], fitted: { ...NOTHING_FITTED, kitchen: "bigPot" } });

  expect(blueprintOffer(view, "bigPot").state).toBe("chosen");
  expect(blueprintOffer(seatFarm(view, 1), "bigPot").state).toBe("chosen");
});

describe("boots and belts", () => {
  test("are bought by each player for themselves, then put on or changed by day", () => {
    const owned = { gear: ["light", "grippy"] as const, worn: { boots: "light", belt: null } as const };

    expect(gearOffer(viewWith(), "light")).toMatchObject({ state: "buy", canBuy: true, label: `Buy the Light Boots for ${GEAR.light.price} and ${GEAR.light.count} feathers` });
    expect(gearOffer(viewWith({ money: GEAR.light.price - 1 }), "light")).toMatchObject({ canBuy: false, short: 1 });
    expect(gearOffer(withOutfit(owned), "light")).toMatchObject({ state: "chosen", label: "You wear the Light Boots" });
    expect(gearOffer(withOutfit(owned), "grippy")).toMatchObject({ state: "choose", label: "Put on the Grippy Boots" });
    expect(gearOffer(withOutfit(owned, { phase: "night" }), "grippy").state).toBe("owned");
  });

  test("of one player are not the partner's", () => {
    expect(gearOffer(seatFarm(firstOnly({ gear: ["light"] }), 1), "light").state).toBe("buy");
  });
});

test("blueprints are on the shelf only for what the player or the farm has to fit them to", () => {
  expect(holdersOnShelf(viewWith())).toEqual(["shooter", "kitchen", "field"]);
  expect(holdersOnShelf(viewWith({ weapons: { crossbow: 1, mortar: 0, blunderbuss: 2 }, tech: { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 1 } }))).toEqual(["shooter", "crossbow", "blunderbuss", "turret", "kitchen", "field"]);
});
