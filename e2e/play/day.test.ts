import { describe, expect, it } from "vitest";
import { viewOf } from "../../shared/snapshot";
import { EMPTY_TILE, newFarm, newPlayer, NO_CROPS, NO_DISHES, NO_SEEDS, type World } from "../../shared/state";
import { DAY_SECONDS, KITCHEN, KITCHEN_REACH, VAN_ARRIVES } from "../../shared/tuning";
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
});
