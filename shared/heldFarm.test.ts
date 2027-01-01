// The farm of docs/PHASE17.md, section 5: what it owns by each round, and where everything stands once dusk has named the ways in.
import { describe, expect, test } from "vitest";
import { moneyBy, ownedBy, settledAtDusk, watchedFarm } from "./heldFarm";
import { duskOf } from "./heldNight";
import { waysOf } from "./nights";
import { distance, type Farm, fullHp, type Structure } from "./state";
import { inStock } from "./structures";
import { BUILD_CLEARANCE, CROW_RATTLE, MORTAR_TURRET, TILE_SIZE, WALL } from "./tuning";
import { makeOf } from "./turrets";
import { entranceById, type EntranceId, entrancesFor, isBuildableGround, squareCenter, tileCenter, zoneOfTile } from "./world";

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const settled = (round: number, seed: number, wallHp?: number): Farm => settledAtDusk(wallHp)(duskOf(watchedFarm(round), round, seed));
const waysIn = (farm: Farm): readonly EntranceId[] => (farm.tonight ? waysOf(farm.tonight) : []);
/** How far inside a way in something stands, measured straight in from the fence, and how far along the fence from its middle. */
function placeBy(way: EntranceId, { square }: Structure): { readonly inside: number; readonly across: number } {
  const door = entranceById(way);
  const at = squareCenter(square);
  const isUpright = door.side === "west" || door.side === "east";
  return { inside: Math.abs(isUpright ? at.x - door.x : at.z - door.z), across: Math.abs(isUpright ? at.z - door.z : at.x - door.x) };
}
const nearestWay = (farm: Farm, built: Structure): EntranceId =>
  waysIn(farm).reduce((best, way) => (distance(entranceById(way), squareCenter(built.square)) < distance(entranceById(best), squareCenter(built.square)) ? way : best));

describe("the farm a watched night is measured on", () => {
  test("is home, the south paddock and the west woodland, with 60 crops", () => {
    const farm = watchedFarm(17);

    expect(farm.land).toEqual({ south: true, west: true, east: false, north: false });
    expect(farm.tiles.filter(({ crop }) => crop).length).toBe(60);
    expect(new Set(farm.tiles.flatMap(({ crop }, tile) => (crop ? [zoneOfTile(tile)] : [])))).toEqual(new Set(["home", "south"]));
    expect(entrancesFor(farm.land).map(({ id }) => id).toSorted()).toEqual(["east", "gate", "north", "paddockEast", "paddockWest", "woods", "woodsNorth"]);
  });

  test("has for its defenses what the plan's average pair earns from round 11 on", () => {
    expect([17, 19, 21].map(moneyBy)).toEqual([3124, 4068, 5009]);
    expect(moneyBy(22) - moneyBy(21)).toBe(moneyBy(18) - moneyBy(17));
    expect(moneyBy(20)).toBeGreaterThan(moneyBy(19));
  });

  test("buys in the plan's order: 5 scarecrow turrets, a mortar turret and 2 bolt throwers by round 17, three rattles by 19, a second and a third mortar turret by 21", () => {
    const owned = (round: number) => { const { turret, mortarTurret, boltThrower, crowRattle } = ownedBy(round); return [turret, mortarTurret, boltThrower, crowRattle]; };

    expect(owned(10)).toEqual([2, 0, 0, 0]);
    expect(owned(17)).toEqual([5, 1, 2, 0]);
    expect(owned(19)).toEqual([5, 1, 2, 3]);
    expect(owned(21)).toEqual([5, 3, 2, 3]);
    expect(owned(22)).toEqual([5, 3, 2, 3]);
  });
});

describe.each([17, 19, 21, 22])("at dusk of round %i, on ten seeds", (round) => {
  const farms = SEEDS.map((seed) => settled(round, seed));

  test("everything stands on ground that can be built on, one thing to a square, and what is set down is out of stock", () => {
    for (const farm of farms) {
      const squares = farm.structures.map(({ square }) => square);
      expect(new Set(squares).size).toBe(squares.length);
      expect(squares.every((square) => isBuildableGround(square, false, BUILD_CLEARANCE, farm.land))).toBe(true);
      expect(new Set(farm.structures.map(({ id }) => id)).size).toBe(squares.length);
      expect((["turret", "mortarTurret", "boltThrower", "crowRattle"] as const).map((item) => inStock(farm, item))).toEqual([0, 0, 0, 0]);
      expect(inStock(farm, "wall")).toBe(farm.walls);
    }
  });

  test("up to three walls stand across each of tonight's ways in, within two squares of the gap", () => {
    for (const farm of farms) {
      const walls = farm.structures.filter(({ kind }) => kind === "wall");
      expect(walls.length + farm.walls).toBe(6);
      for (const way of waysIn(farm)) {
        const here = walls.filter((wall) => nearestWay(farm, wall) === way);
        expect(here.length).toBeLessThanOrEqual(3);
        expect(here.every((wall) => placeBy(way, wall).inside <= 3 && placeBy(way, wall).across <= TILE_SIZE * 1.5)).toBe(true);
      }
    }
  });

  test("every turret that shoots stands 3 to 6 m inside one of tonight's ways in, a mortar turret far enough in to reach the walls", () => {
    for (const farm of farms) {
      const shooting = farm.structures.filter((each) => each.kind === "turret" && makeOf(each) !== "rattle");
      expect(shooting.length).toBe(farm.tech.turret + farm.tech.mortarTurret + farm.tech.boltThrower);
      for (const turret of shooting) {
        const { inside, across } = placeBy(nearestWay(farm, turret), turret);
        expect(inside).toBeGreaterThanOrEqual(3);
        expect(inside).toBeLessThanOrEqual(6);
        expect(across).toBeLessThanOrEqual(4 * TILE_SIZE + TILE_SIZE / 2);
        if (makeOf(turret) === "mortar") expect(inside).toBeGreaterThanOrEqual(MORTAR_TURRET.nearest + 1.4);
      }
    }
  });

  test("the rattles stand among the plots, and once there are three every crop is within one's reach", () => {
    for (const farm of farms) {
      const rattles = farm.structures.filter((each) => each.kind === "turret" && makeOf(each) === "rattle").map(({ square }) => squareCenter(square));
      const crops = farm.tiles.flatMap(({ crop }, tile) => (crop ? [tileCenter(tile)] : []));
      const reached = crops.filter((crop) => rattles.some((rattle) => distance(rattle, crop) <= CROW_RATTLE.range));
      expect(rattles.length).toBe(farm.tech.crowRattle);
      expect(reached.length).toBe(rattles.length >= 3 ? crops.length : 0);
    }
  });
});

test("walls set down by a pair built for it have 155 health, and plain ones the usual", () => {
  const strong = settled(21, 1, 155).structures.filter(({ kind }) => kind === "wall");
  const plain = settled(21, 1).structures.filter(({ kind }) => kind === "wall");

  expect(strong.map((wall) => [wall.hp, fullHp(wall)])).toEqual(strong.map(() => [155, 155]));
  expect(plain.map((wall) => [wall.hp, fullHp(wall)])).toEqual(plain.map(() => [WALL.hp, WALL.hp]));
});
