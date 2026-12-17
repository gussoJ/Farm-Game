import { describe, expect, test } from "vitest";
import { doFarm, farmInteraction, sow } from "./farming";
import { placeFinds } from "./finds";
import { EMPTY_TILE, type Farm, type Tile, type World } from "./state";
import { aStructure, bareFarm, playerIn, testWorld } from "./testWorld";
import { BUILD_CLEARANCE, COMPOST, COMPOST_HEAP, CROPS, DEFENSES, FINDS, SOIL, TILE_COUNT, WALL } from "./tuning";
import { isBuildableGround, squareAt, squareCenter, tileCenter } from "./world";

const at = tileCenter(5);
function field(farm: Partial<Farm> = {}, ...placed: readonly [number, Partial<Tile>][]): World {
  const tiles = Array.from({ length: TILE_COUNT }, (_, index) => ({ ...EMPTY_TILE, ...placed.find(([each]) => each === index)?.[1] }));
  return testWorld({ farm: { tiles, ...farm }, one: { x: at.x, z: at.z } });
}
const one = (world: World) => playerIn(world, 0);
const act = (world: World, pointed: number | null = null) => {
  const what = farmInteraction(world, one(world), pointed);
  return what ? doFarm(world, one(world), what) : world;
};

describe("sowing", () => {
  test("crop and defense seeds go on bare tiles only", () => {
    const world = field({ seeds: { ...bareFarm().seeds, marigold: 1 } }, [6, { crop: "carrot" }]);
    const sown = sow(world, one(world), 5, "marigold");
    expect(sown.farm.tiles[5]?.guard).toEqual({ kind: "marigold", uses: DEFENSES.marigold.uses });
    expect(sown.farm.seeds.marigold).toBe(0);
    expect(sow(world, one(world), 6, "carrot")).toBe(world);
  });

  test("compost makes the soil richer and the plant half a day older, once a day", () => {
    const world = field({ compost: 2 }, [5, { crop: "pumpkin", soil: 1 }]);
    const fed = sow(world, one(world), 5, "compost");
    expect(fed.farm.tiles[5]).toMatchObject({ soil: 1 + SOIL.compost, grown: COMPOST.growth, composted: true });
    expect(fed.farm.compost).toBe(1);
    expect(sow(fed, one(fed), 5, "compost")).toBe(fed);
  });

  test("a crop compost ripens is judged at once", () => {
    const world = field({ compost: 1 }, [5, { crop: "carrot", grown: CROPS.carrot.days - COMPOST.growth, soil: 3 }]);
    expect(sow(world, one(world), 5, "compost").farm.tiles[5]?.quality).not.toBeNull();
  });
});

describe("pressing E in the field", () => {
  test("at the heap puts four of the most plentiful tops, vines or seeds in, for one compost", () => {
    const world = { ...field({ byproducts: { carrot: 3, tomato: 9, pumpkin: 0 } }), players: field().players.map((each) => ({ ...each, ...COMPOST_HEAP })) };
    const after = act(world);
    expect(after.farm.byproducts.tomato).toBe(9 - COMPOST.byproducts);
    expect(after.farm.compost).toBe(1);
    expect(after.events).toContainEqual({ type: "composted", slot: 0 });
  });

  test("picks a ripe crop before pulling up a defensive plant, and pulls one up when pointed at", () => {
    const marigold = { guard: { kind: "marigold", uses: 1 }, grown: DEFENSES.marigold.days } as const;
    const world = field({}, [5, marigold], [6, { crop: "carrot", grown: CROPS.carrot.days }]);
    expect(farmInteraction(world, one(world), 5)).toEqual({ kind: "pick", tile: 6 });
    const pulled = act(field({}, [5, { ...marigold, soil: 3 }]), 5);
    expect(pulled.farm.tiles[5]).toEqual({ ...EMPTY_TILE, soil: 3 });
  });

  test("takes a find underfoot: a branch is kept, mushrooms heal, a crate holds seeds", () => {
    const lying = (kind: "branch" | "mushrooms" | "crate") => ({ ...field({ finds: [{ id: 9, kind, crop: "tomato", ...at }] }), players: field().players.map((each) => (each.slot === 0 ? { ...each, ...at, hp: 50 } : each)) });
    expect(act(lying("branch")).farm).toMatchObject({ branches: 1, finds: [] });
    expect(one(act(lying("mushrooms"))).hp).toBe(50 + FINDS.heal);
    expect(act(lying("crate")).farm.seeds.tomato).toBe(FINDS.crateSeeds);
  });

  test("with a branch, mends a damaged wall all the way at once", () => {
    const square = squareAt({ x: at.x, z: at.z - 3 }) ?? 0;
    const world = { ...field({ branches: 1, structures: [aStructure({ square, hp: 10 })] }), players: field().players.map((each) => ({ ...each, ...squareCenter(square), z: squareCenter(square).z + 1.5 })) };
    const after = act(world);
    expect(after.farm.structures[0]?.hp).toBe(WALL.hp);
    expect(after.farm.branches).toBe(0);
  });
});

test("each morning two or three things lie on free open ground, mushrooms by the fence", () => {
  for (let seed = 1; seed < 60; seed += 1) {
    const { finds, nextId } = placeFinds({ ...bareFarm(), random: seed * 7907 });
    expect(finds.length).toBeGreaterThanOrEqual(FINDS.least);
    expect(finds.length).toBeLessThanOrEqual(FINDS.most);
    expect(nextId).toBe(bareFarm().nextId + finds.length);
    for (const find of finds) expect(isBuildableGround(squareAt(find) ?? -1, false, BUILD_CLEARANCE)).toBe(true);
  }
});
