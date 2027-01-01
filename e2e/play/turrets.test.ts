import { describe, expect, it } from "vitest";
import { duskOf } from "../../shared/heldNight";
import { ownedBy, watchedFarm } from "../../shared/heldFarm";
import { viewOf } from "../../shared/snapshot";
import { distance, type Farm, newFarm, NO_TECH, type Structure, type World } from "../../shared/state";
import { canPlace, place } from "../../shared/structures";
import { playerIn, testWorld } from "../../shared/testWorld";
import { entranceById, squareCenter } from "../../shared/world";
import { turretJob, turretToBuy } from "./turrets";

describe("the turrets the play script's pair buys", () => {
  const morning = (day: number, money: number, tech: Partial<Farm["tech"]>) =>
    viewOf(testWorld({ farm: { phase: "morning", day, money, tech: { ...NO_TECH, ...tech }, materials: { slime: 3, feathers: 3, shell: 3 } } }), 0);

  it("come in the plan's order: two scarecrows, then a mortar turret once it is sold", () => {
    expect(turretToBuy(morning(5, 400, { turret: 1 }))).toBe("turret");
    expect(turretToBuy(morning(10, 9999, { turret: 2 }))).toBeNull();
    expect(turretToBuy(morning(11, 774, { turret: 2 }))).toBe("mortarTurret");
  });

  it("wait for the money", () => {
    expect(turretToBuy(morning(11, 374, { turret: 2, mortarTurret: 1 }))).toBeNull();
  });
});

describe("where the play script's pair puts its turrets at dusk", () => {
  const atDusk = (farm: Partial<Farm> = {}): World => testWorld({ farm: { ...duskOf({ ...watchedFarm(19), walls: 0 }, 19, 1), ...farm }, one: { x: -1, z: -2 }, two: { x: 1, z: 2 } });
  /** The dusk played with each walk landing where the job asks, until nobody has anything left to set down. */
  const settle = (start: World): World => {
    let world = start;
    for (let step = 0; step < 40; step += 1) {
      for (const slot of [0, 1]) {
        const job = turretJob(viewOf(world, 0), playerIn(world, slot));
        if (!job) continue;
        const [, item, square] = job.key.split(" ");
        const there: World = { ...world, players: world.players.map((each) => (each.slot === slot ? { ...each, ...job.to } : each)) };
        expect(canPlace(there, playerIn(there, slot), item as "turret", Number(square)), job.key).toBe(true);
        world = place(there, playerIn(there, slot), item as "turret", Number(square));
      }
    }
    return world;
  };
  const shooters = ({ farm }: World): readonly Structure[] => farm.structures.filter(({ make }) => make !== "rattle");
  const isByAWay = (world: World, { square }: Structure): boolean => (viewOf(world, 0).night?.ways ?? []).some((way) => distance(entranceById(way), squareCenter(square)) < 9);

  it("is by tonight's ways in, all the farm owns, each from a spot the game lets it build from", () => {
    const owned = ownedBy(19);
    const done = settle(atDusk());

    expect(done.farm.structures).toHaveLength(owned.turret + owned.mortarTurret + owned.boltThrower + owned.crowRattle);
    expect(shooters(done).every((each) => isByAWay(done, each))).toBe(true);
  });

  it("leaves out a rattle that would reach no more crops, and goes on with the rest", () => {
    const home = { south: false, east: false, west: false, north: false };
    const done = settle(atDusk(duskOf({ ...watchedFarm(19), land: home, tiles: newFarm(1).tiles, walls: 0 }, 19, 1)));
    const count = (make?: string) => done.farm.structures.filter((each) => each.make === make).length;
    const owned = ownedBy(19);

    expect(count("rattle")).toBeLessThan(owned.crowRattle);
    expect([count(), count("mortar"), count("bolt")]).toEqual([owned.turret, owned.mortarTurret, owned.boltThrower]);

    const without = { ...done, farm: { ...done.farm, structures: done.farm.structures.filter(({ make }) => make !== "bolt") } };
    expect(turretJob(viewOf(without, 0), playerIn(without, 1))?.key).toMatch(/^stand boltThrower/);
  });

  it("gives the two players different things to carry", () => {
    const view = viewOf(atDusk(), 0);
    const world = atDusk();

    expect(turretJob(view, playerIn(world, 0))?.key).not.toBe(turretJob(view, playerIn(world, 1))?.key);
  });

  it("first has one of the two take up what stands where nothing comes tonight", () => {
    const ways = viewOf(atDusk(), 0).night?.ways ?? [];
    const far = Array.from({ length: 46 * 40 }, (_, square) => square).find((square) => ways.every((way) => distance(entranceById(way), squareCenter(square)) > 15)) ?? 0;
    const world = atDusk({ structures: [{ id: 900, kind: "turret", make: "bolt", square: far, hp: 0, cooldown: 0 }] });

    expect(turretJob(viewOf(world, 0), playerIn(world, 0))?.key).toBe(`fetch boltThrower ${far}`);
    expect(turretJob(viewOf(world, 0), playerIn(world, 1))?.key).toMatch(/^stand /);
  });
});
