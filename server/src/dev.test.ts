import { describe, expect, it } from "vitest";
import { orderFor } from "../../shared/economy";
import { newFarm } from "../../shared/state";
import { QUIET_NIGHT, testWorld } from "../../shared/testWorld";
import { isTileOpen } from "../../shared/world";
import { gearedFor, sureDrop, withToys } from "./dev";

describe("a sure drop, for trying it out", () => {
  const killed = { type: "killed", enemy: "slug", id: 7, slot: 0, damage: 1, angle: 0, poise: 0, weak: false, armored: false, x: 3, z: 4 } as const;
  const night = testWorld({ farm: QUIET_NIGHT });

  it("lies where the next pest dies, and no second one while it lies there", () => {
    const first = sureDrop({ ...night, events: [killed] });

    expect(first.farm.finds).toMatchObject([{ kind: "wobbler", x: 3, z: 4 }]);
    expect(first.events.at(-1)).toMatchObject({ type: "rareDropped" });
    expect(sureDrop({ ...first, events: [killed] }).farm.finds).toHaveLength(1);
  });

  it("can come with one in both players' hands, at any level", () => {
    const { weapons, second } = withToys(newFarm(1), 2);

    expect([weapons.wobbler, second.weapons.wobbler]).toEqual([2, 2]);
  });

  it("needs a pest to die, at night", () => {
    const day = { ...testWorld(), events: [killed] };

    expect(sureDrop(night)).toBe(night);
    expect(sureDrop(day)).toBe(day);
  });
});

describe("a farm started on a later day", () => {
  it("is left alone on day 1", () => {
    const farm = newFarm(1);

    expect(gearedFor(farm, 1)).toBe(farm);
  });

  it("has the day, the weapons and the walls an average pair would have by day 8", () => {
    const farm = gearedFor(newFarm(1), 8);

    expect(farm.day).toBe(8);
    expect(farm.weapons).toEqual({ crossbow: 3, mortar: 2, blunderbuss: 1 });
    expect(farm.second).toEqual({ weapons: farm.weapons, byproducts: farm.byproducts, bigCan: farm.tech.bigCan, outfit: farm.outfit });
    expect(farm.walls).toBe(10);
    expect(farm.tech.turret).toBe(2);
  });

  it("asks for that day's order, not the first day's", () => {
    const start = newFarm(1);

    expect(gearedFor(start, 8).order).toEqual(orderFor(8, start.random)[0]);
  });

  it("has as many crops planted as an average pair grows by then, since a night's size follows the crops", () => {
    const planted = (day: number) => gearedFor(newFarm(1), day).tiles.filter((tile) => tile.crop).length;

    expect([planted(4), planted(10)]).toEqual([22, 34]);
  });

  it("plants nothing on land that is not bought, however late the day", () => {
    const farm = gearedFor(newFarm(1), 30);

    expect(farm.tiles.every((tile, index) => tile.crop !== "carrot" || isTileOpen(index, farm.land))).toBe(true);
  });
});
