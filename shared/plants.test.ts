import { describe, expect, test } from "vitest";
import { growThorns, sowThorn, stepPlants } from "./plants";
import { edibleTiles } from "./soil";
import { EMPTY_TILE, type Farm, type Guard, type Tile, type World } from "./state";
import { aCrow, aSlug, bareFarm, playerIn, testWorld } from "./testWorld";
import { DEFENSES, PADDOCK_FASTER_DAYS, PUFFBALL, SHOOTER, SLUG, THORN, TILE_COUNT } from "./tuning";
import { HOME_ONLY, isBuildableGround, SQUARE_COUNT, squareCenter, tileCenter } from "./world";

const grown = (kind: Guard["kind"]): Partial<Tile> => ({ guard: { kind, uses: DEFENSES[kind].uses }, grown: DEFENSES[kind].days });
function farmWith(change: Partial<Farm>, ...placed: readonly [number, Partial<Tile>][]): Partial<Farm> {
  return { tiles: Array.from({ length: TILE_COUNT }, (_, index) => ({ ...EMPTY_TILE, ...placed.find(([at]) => at === index)?.[1] })), ...change };
}
const night = (farm: Partial<Farm>): World => testWorld({ farm: { phase: "night", ...farm } });

describe("marigolds", () => {
  test("keep slugs off the crops right next to them while there are others", () => {
    const farm = farmWith({}, [5, grown("marigold")], [6, { crop: "carrot" }], [11, { crop: "carrot" }]);
    expect(edibleTiles(farm as Farm).map(({ tile }) => tile)).toEqual([11]);
  });

  test("but a hungry slug eats next to one if that is all there is, and a seedling marigold keeps nobody off", () => {
    expect(edibleTiles(farmWith({}, [5, grown("marigold")], [6, { crop: "carrot" }]) as Farm).map(({ tile }) => tile)).toEqual([6]);
    const young = farmWith({}, [5, { guard: { kind: "marigold", uses: 1 } }], [6, { crop: "carrot" }], [11, { crop: "carrot" }]);
    expect(edibleTiles(young as Farm)).toHaveLength(2);
  });
});

describe("thornbushes", () => {
  const spot = tileCenter(5);

  test("prick a slug crawling through, slow it, and wear out after five", () => {
    const world = night(farmWith({ slugs: [aSlug({ ...spot })] }, [5, grown("thornbush")]));
    const after = stepPlants(world, 0.05);
    expect(after.farm.slugs[0]).toMatchObject({ hp: SLUG.hp - THORN.damage, slowed: THORN.slowSeconds });
    expect(after.farm.tiles[5]?.guard?.uses).toBe(DEFENSES.thornbush.uses - 1);
    expect(after.events.map(({ type }) => type)).toEqual(["hit", "pricked"]);
    // Slowed already: it slips through.
    expect(stepPlants(after, 0.05).farm.tiles[5]?.guard?.uses).toBe(DEFENSES.thornbush.uses - 1);
    const last = night(farmWith({ slugs: [aSlug({ ...spot })] }, [5, { ...grown("thornbush"), guard: { kind: "thornbush", uses: 1 } }]));
    expect(stepPlants(last, 0.05).farm.tiles[5]).toEqual(EMPTY_TILE);
  });

  test("grow on open ground too, without water, and prick there", () => {
    const square = Array.from({ length: SQUARE_COUNT }, (_, each) => each).find((each) => isBuildableGround(each, false, 0) && Math.hypot(squareCenter(each).x, squareCenter(each).z + 6) < 2) ?? 0;
    const at = squareCenter(square);
    const world = testWorld({ farm: { seeds: { ...bareFarm().seeds, thornbush: 1 } }, one: { x: at.x + 1, z: at.z } });
    const sown = sowThorn(world, playerIn(world, 0), square);
    expect(sown.farm.thorns).toEqual([{ id: world.farm.nextId, square, grown: 0, uses: DEFENSES.thornbush.uses }]);
    expect(sowThorn(sown, playerIn(sown, 0), square).farm.thorns).toHaveLength(1);
    const thorns = growThorns(growThorns(sown.farm.thorns));
    const pricked = stepPlants(night({ thorns, slugs: [aSlug({ ...at })] }), 0.05);
    expect(pricked.farm.slugs[0]?.hp).toBe(SLUG.hp - THORN.damage);
  });

  test("can be sown on land the farm has bought, and not on land it has not", () => {
    const bought = { ...HOME_ONLY, south: true };
    const square = Array.from({ length: SQUARE_COUNT }, (_, each) => each).find((each) => isBuildableGround(each, false, 0, bought) && !isBuildableGround(each, false, 0)) ?? 0;
    const at = squareCenter(square);
    const sowing = (land: typeof bought) => {
      const world = testWorld({ farm: { land, seeds: { ...bareFarm().seeds, thornbush: 1 } }, one: { x: at.x + 1, z: at.z } });
      return sowThorn(world, playerIn(world, 0), square).farm;
    };
    expect(sowing(bought)).toMatchObject({ thorns: [{ square }], seeds: { thornbush: 0 } });
    expect(sowing(HOME_ONLY)).toMatchObject({ thorns: [], seeds: { thornbush: 1 } });
  });

  test("grow a day faster on the paddock's open ground, as its sign promises", () => {
    const squares = Array.from({ length: SQUARE_COUNT }, (_, each) => each);
    const paddock = squares.find((each) => isBuildableGround(each, false, 0, { ...HOME_ONLY, south: true }) && !isBuildableGround(each, false, 0)) ?? 0;
    const home = squares.find((each) => isBuildableGround(each, false, 0)) ?? 0;
    const sown = [paddock, home].map((square, id) => ({ id, square, grown: 0, uses: DEFENSES.thornbush.uses }));
    expect(growThorns(sown).map(({ grown }) => grown)).toEqual([1 + PADDOCK_FASTER_DAYS, 1]);
    expect(growThorns(growThorns(sown)).map(({ grown }) => grown)).toEqual([DEFENSES.thornbush.days, DEFENSES.thornbush.days]);
  });
});

describe("a plant is no turret", () => {
  const spot = tileCenter(5);

  test("a puffball's burst breaks off a windup", () => {
    const windup = aSlug({ ...spot, act: "windup", since: 0.1, temper: "bold", hp: 100, maxHp: 100 });
    const after = stepPlants(night(farmWith({ slugs: [windup] }, [5, grown("puffball")])), 0.05);
    expect(after.farm.slugs[0]?.act).toBe("hurt");
    expect(after.events.map(({ type }) => type)).toContain("interrupted");
  });

  test.each(["puffball", "thornbush"] as const)("a %s's kill through a weak point leaves its material", (kind) => {
    const lying = aSlug({ ...spot, act: "recover", hp: 2 });
    const start = night(farmWith({ slugs: [lying] }, [5, grown(kind)]));
    const after = stepPlants(start, 0.05);
    expect(after.farm.slugs).toEqual([]);
    expect(after.farm.materials.slime).toBe(start.farm.materials.slime + 1);
  });
});

describe("puffballs", () => {
  const spot = tileCenter(5);

  test("burst when a slug comes near, hurting and slowing everything around", () => {
    const close = aSlug({ id: 1, x: spot.x + PUFFBALL.trigger * 0.9, z: spot.z });
    const around = aSlug({ id: 2, x: spot.x - PUFFBALL.radius * 0.9, z: spot.z });
    const far = aSlug({ id: 3, x: spot.x + PUFFBALL.radius * 2, z: spot.z });
    const after = stepPlants(night(farmWith({ slugs: [close, around, far] }, [5, grown("puffball")])), 0.05);
    expect(after.farm.slugs.map(({ hp }) => hp)).toEqual([SLUG.hp - PUFFBALL.damage, SLUG.hp - PUFFBALL.damage, SLUG.hp]);
    expect(after.farm.tiles[5]).toEqual(EMPTY_TILE);
    expect(after.events.at(-1)).toMatchObject({ type: "puffed", tile: 5 });
  });

  test("burst when shot, and catch low crows but not high ones", () => {
    const shot = { x: spot.x + 0.2, z: spot.z, slot: 0, gun: { ...SHOOTER, slowSeconds: 0, pierces: false, splash: 0, cooldown: 0, damage: 1 }, angle: 0, speed: 20, seconds: 0.5, from: spot, struck: [] } as const;
    const low = aCrow({ id: 7, x: spot.x + 1.5, z: spot.z, height: 1 });
    const high = aCrow({ id: 8, x: spot.x - 1.5, z: spot.z, height: 3 });
    const world = { ...night(farmWith({ crows: [low, high] }, [5, grown("puffball")])), shots: [shot] };
    const after = stepPlants(world, 0.05);
    expect(after.farm.tiles[5]).toEqual(EMPTY_TILE);
    expect(after.farm.crows.find(({ id }) => id === 8)?.hp).toBe(aCrow().hp);
  });

  test("a young puffball does nothing", () => {
    const world = night(farmWith({ slugs: [aSlug({ ...spot })] }, [5, { guard: { kind: "puffball", uses: 1 } }]));
    expect(stepPlants(world, 0.05)).toBe(world);
  });
});
