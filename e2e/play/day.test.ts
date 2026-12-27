import { describe, expect, it } from "vitest";
import { viewOf } from "../../shared/snapshot";
import { EMPTY_TILE, newFarm, newPlayer, NO_CROPS, NO_DISHES, NO_OUTFIT, NO_SEEDS, type World } from "../../shared/state";
import { DAY_SECONDS, KITCHEN, KITCHEN_REACH, LAND, VAN_ARRIVES, WORKBENCH, WORKBENCH_REACH } from "../../shared/tuning";
import { isTileOpen } from "../../shared/world";
import { dayJob, seedToBuy } from "./day";

const world = (farm: Partial<World["farm"]> = {}): World => ({
  farm: { ...newFarm(1), phase: "day", secondsLeft: 100, ...farm },
  players: [newPlayer(0, "Ann"), newPlayer(1, "Bob")],
  shots: [],
  events: [],
});

describe("what the play script's player buys in the morning", () => {
  const lowOnSeeds = { seeds: { ...NO_SEEDS, carrot: 2 } };

  it("guards the field with marigolds first when the farm has none and money to spare", () => {
    expect(seedToBuy(viewOf(world({ ...lowOnSeeds, money: 155 }), 1))).toBe("marigold");
  });

  it("tops up the seeds the order needs once marigolds grow, or when money is short", () => {
    const guarded = newFarm(1).tiles.map((tile, index) => (index === 40 ? { ...EMPTY_TILE, guard: { kind: "marigold" as const, uses: 1 } } : tile));
    expect(seedToBuy(viewOf(world({ ...lowOnSeeds, money: 155, tiles: guarded }), 1))).toBe("carrot");
    expect(seedToBuy(viewOf(world({ ...lowOnSeeds, money: 40 }), 1))).toBe("carrot");
  });

  it("never asks for mushroom seeds, which the shop does not sell", () => {
    const guarded = newFarm(1).tiles.map((tile, index) => (index === 40 ? { ...EMPTY_TILE, guard: { kind: "marigold" as const, uses: 1 } } : tile));
    const stocked = { ...NO_SEEDS, carrot: 9, tomato: 9, pumpkin: 9 };
    expect(seedToBuy(viewOf(world({ seeds: stocked, money: 0, tiles: guarded }), 1))).toBeNull();
  });
});

describe("what the play script's player does by day", () => {
  it("hands a dish over from the crate's open side, within reach of it", () => {
    const farm = world();
    const carrier = { ...newPlayer(0, "Ann"), carrying: { dish: "soup" as const, cooked: true } };
    const job = dayJob(viewOf(farm, 1), carrier);
    expect(job?.key).toBe("deliver");
    expect(job && Math.hypot(job.to.x - KITCHEN.crate.x, job.to.z - KITCHEN.crate.z)).toBeLessThan(KITCHEN_REACH - (job?.near ?? 0));
    expect(job?.to.x).toBeLessThan(KITCHEN.crate.x);
  });

  it("rings the bell once the van has paid for the whole order and there is nothing else to do", () => {
    const full = { ...NO_DISHES, soup: 1 };
    const idle = { tiles: newFarm(1).tiles.map(() => EMPTY_TILE), seeds: NO_SEEDS, crops: NO_CROPS, byproducts: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 }, order: full, crate: full };
    const at = (secondsLeft: number) => dayJob(viewOf(world({ ...idle, secondsLeft }), 1), newPlayer(0, "Ann"))?.key;
    expect(at(DAY_SECONDS - VAN_ARRIVES - 1)).toBe("bell");
    expect(at(DAY_SECONDS - 10)).toBeUndefined();
  });

  it("plants only on land the farm owns", () => {
    const farm = world();
    const planted = farm.farm.tiles.map((tile, index) => (isTileOpen(index, farm.farm.land) ? { ...tile, crop: "carrot" as const, watered: true } : EMPTY_TILE));
    const beyond = world({ tiles: planted, crops: NO_CROPS, seeds: { ...NO_SEEDS, carrot: 5 }, byproducts: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 } });
    expect(dayJob(viewOf(beyond, 1), newPlayer(0, "Ann"))?.key ?? "nothing").not.toMatch(/^plant/);
  });

  it("goes on cooking to sell once the order is taken care of", () => {
    const farm = world({ order: { ...NO_DISHES, soup: 1 }, crate: { ...NO_DISHES, soup: 1 }, crops: { ...NO_CROPS, carrot: 9 } });
    expect(dayJob(viewOf(farm, 1), newPlayer(0, "Ann"))?.key).toBe("chop");
  });

  it("first picks the free special of a weapon at level 2, at the workbench, and goes on once it owns one", () => {
    const owed = { weapons: { crossbow: 2, mortar: 0, blunderbuss: 0 } };
    const job = dayJob(viewOf(world(owed), 0), newPlayer(0, "Ann"));

    expect(job?.key).toBe("special crossbow");
    expect(job && Math.hypot(job.to.x - WORKBENCH.x, job.to.z - WORKBENCH.z)).toBeLessThan(WORKBENCH_REACH - (job?.near ?? 0));
    expect(dayJob(viewOf(world({ ...owed, outfit: { ...NO_OUTFIT, blueprints: ["twinBolts"] } }), 0), newPlayer(0, "Ann"))?.key).not.toMatch(/^special/);
  });

  it("buys the cheapest land it has the money for, at its sign", () => {
    const at = (money: number) => dayJob(viewOf(world({ money, crops: NO_CROPS }), 1), newPlayer(0, "Ann"));
    expect(at(LAND.south.price)?.key).toBe("land south");
    expect(at(LAND.south.price)?.to).toEqual(LAND.south.sign);
    expect(at(LAND.south.price - 1)?.key).not.toMatch(/^land/);
  });
});
