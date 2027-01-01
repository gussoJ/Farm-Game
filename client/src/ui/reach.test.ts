import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_TECH } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { EVERY_LAND } from "../../../shared/world";
import { BLUEPRINTS, GEAR, LAND, TECH } from "../../../shared/tuning";
import { nextInShop, reachLine } from "./reach";

const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", ...farm } }), 0);

describe("the morning's line about what is within reach", () => {
  test("names the cheapest land not yet bought, and how much is missing", () => {
    expect(reachLine(viewWith({ money: LAND.south.price - 120 }))).toBe("120 more and the South Paddock is yours.");
    expect(reachLine(viewWith({ money: 0, land: { ...EVERY_LAND, north: false } }))).toBe(`${LAND.north.price} more and the North Grounds is yours.`);
  });

  test("says where to go once the money is there", () => {
    expect(reachLine(viewWith({ money: LAND.south.price }))).toBe(`The South Paddock is yours for ${LAND.south.price}. Its sign stands at the south fence.`);
  });

  test("moves on to the shop once all the land is bought, and falls silent when nothing is left to save for", () => {
    const tech = { ...NO_TECH, bigCan: 1, quickStove: 1, sprinkler: 2, turret: 2 };

    expect(reachLine(viewWith({ money: TECH.bigCan.price - 5, land: EVERY_LAND }))).toBe("5 more and the Big Watering Can is yours.");
    expect(reachLine(viewWith({ money: 9999, land: EVERY_LAND, tech }))).toBeNull();
  });

  test("names the next turret or sprinkler at what it costs now, since there is always one more", () => {
    const tech = { ...NO_TECH, bigCan: 1, quickStove: 1, sprinkler: 2, turret: 2 };

    expect(reachLine(viewWith({ money: 400, land: EVERY_LAND, tech }))).toBe("30 more and another Scarecrow Turret is yours.");
    expect(reachLine(viewWith({ money: 500, land: EVERY_LAND, tech }))).toBe("75 more and another Sprinkler is yours.");
    expect(reachLine(viewWith({ money: 300, land: EVERY_LAND, tech: { ...tech, turret: 0 } }))).toBe("75 more and a Scarecrow Turret is yours.");
  });
});

describe("the one thing the shop marks", () => {
  test("is what the least more money would buy", () => {
    expect(nextInShop(viewWith({ money: TECH.bigCan.price - 5 }))).toEqual({ id: "bigCan", short: 5 });
  });

  test("leaves out what money alone cannot buy, and what is already in reach", () => {
    const boots = { money: GEAR.muddy.price - 1, materials: { slime: 1, feathers: 0, shell: 0 } };

    expect(nextInShop(viewWith(boots))).toEqual({ id: "muddy", short: 1 });
    expect(nextInShop(viewWith({ ...boots, materials: { slime: 0, feathers: 0, shell: 0 } }))).toEqual({ id: "bigCan", short: TECH.bigCan.price - boots.money });
    expect(nextInShop(viewWith({ money: 9999 }))).toBeNull();
  });

  test("is a new kind of turret only from its day on, and its first only with the material there", () => {
    // No turret yet, so no turret blueprint is on the shelf to come first.
    const farm = { money: 270, tech: { ...NO_TECH, bigCan: 1, quickStove: 1, sprinkler: 1 } };
    const feathers = { slime: 0, feathers: 3, shell: 0 };

    expect(nextInShop(viewWith({ ...farm, day: 17, materials: feathers }))).toEqual({ id: "turret", short: 105 });
    expect(nextInShop(viewWith({ ...farm, day: 18 }))).toEqual({ id: "turret", short: 105 });
    expect(nextInShop(viewWith({ ...farm, day: 18, materials: feathers }))).toEqual({ id: "crowRattle", short: 55 });
    // The second rattle costs what the first scarecrow does, so that one is left out here.
    const { turret: _, ...noScarecrow } = { ...farm.tech, crowRattle: 1 };
    expect(nextInShop({ ...viewWith({ ...farm, day: 18 }), tech: noScarecrow as Farm["tech"] })).toEqual({ id: "crowRattle", short: 105 });
  });

  test("leaves out a kind the server does not count", () => {
    const { crowRattle: _, ...older } = { ...NO_TECH, bigCan: 1, quickStove: 1, sprinkler: 1 };
    const view = { ...viewWith({ money: 270, day: 18, materials: { slime: 0, feathers: 3, shell: 0 } }), tech: older as Farm["tech"] };

    expect(nextInShop(view)).toEqual({ id: "turret", short: 105 });
  });

  test("is never a special that is still free at the workbench", () => {
    const poor = { money: BLUEPRINTS.barbed.price - 1, materials: { slime: 3, feathers: 0, shell: 0 } };

    expect(nextInShop(viewWith({ ...poor, weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 } }))).toEqual({ id: "barbed", short: 1 });
    expect(nextInShop(viewWith({ ...poor, weapons: { crossbow: 2, mortar: 0, blunderbuss: 0 } }))?.id).not.toBe("barbed");
  });
});
