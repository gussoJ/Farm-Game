// What the four knacks of craft do on the farm (docs/SKILLS.md, section 3), for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter } from "./field";
import { upgradeFarm } from "./migrate";
import { SAVED_IN_P5 } from "./savedInP5";
import { EMPTY_TREE, type KnackId } from "./skills";
import { type Buildable, EMPTY_TILE, type Farm, type GameEvent, type Player, type Slot, type Tile, type World } from "./state";
import { bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CAN_USES, CROPS, TILE_SIZE } from "./tuning";
import { tileCenter } from "./world";

const SEATS: readonly Slot[] = [0, 1];
const FAR = { x: 11, z: 11 } as const;

/** The farm's trees with this knack in one seat, and nothing in the other. */
const knowing = (slot: Slot, knack: KnackId): Pick<Farm, "skills"> => {
  const tree = { ...EMPTY_TREE, knacks: [knack] };
  return { skills: slot === 0 ? [tree, EMPTY_TREE] : [EMPTY_TREE, tree] };
};
const ripe = (crop: "carrot" | "tomato"): Tile => ({ ...EMPTY_TILE, crop, grown: CROPS[crop].days });
const young = (change: Partial<Tile> = {}): Tile => ({ ...EMPTY_TILE, crop: "carrot", ...change });
/** Bare soil but for these tiles. */
const field = (...placed: readonly (readonly [number, Tile])[]): Pick<Farm, "tiles"> => ({ tiles: bareFarm().tiles.map((tile, index) => placed.find(([at]) => at === index)?.[1] ?? tile) });
/** One seat's player as told, and the partner out of the way. */
const worldFor = (slot: Slot, player: Partial<Player>, farm: Partial<Farm>): World => testWorld({ farm, ...(slot === 0 ? { one: player, two: FAR } : { one: FAR, two: player }) });
const ofType = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is GameEvent & { readonly type: T } => event.type === type);
const tilesOf = (world: World, type: "harvested" | "watered") => ofType(world, type).map(({ tile }) => tile);

describe.each(SEATS)("in seat %i", (slot) => {
  const partner: Slot = slot === 0 ? 1 : 0;

  describe("Short rows bends: a row needs three", () => {
    const press = { type: "interact", down: true, tile: 5, dish: null } as const;
    const pick = (farm: Pick<Farm, "tiles">, skills: Pick<Farm, "skills">) => applyAction(worldFor(slot, tileCenter(5), { ...farm, ...skills }), slot, press);

    test("two ripe crops of a kind side by side come up at once, one note after the other", () => {
      const picked = pick(field([5, ripe("carrot")], [6, ripe("carrot")]), knowing(slot, "shortRows"));

      expect(tilesOf(picked, "harvested")).toEqual([5, 6]);
      expect(ofType(picked, "harvested").map(({ note }) => note)).toEqual([0, 1]);
      expect(picked.farm.crops.carrot).toBe(testWorld().farm.crops.carrot + 2);
    });

    test("not two kinds, not two with a gap between, and not one above the other", () => {
      const only = (...placed: readonly (readonly [number, Tile])[]) => tilesOf(pick(field([5, ripe("carrot")], ...placed), knowing(slot, "shortRows")), "harvested");

      expect([only([6, ripe("tomato")]), only([7, ripe("carrot")]), only([9, ripe("carrot")]), only([6, young()])]).toEqual([[5], [5], [5], [5]]);
    });

    test("without it, or with only the partner knowing it, two come up one by one and three still together", () => {
      const pair = field([5, ripe("carrot")], [6, ripe("carrot")]);

      expect(tilesOf(pick(pair, knowing(partner, "shortRows")), "harvested")).toEqual([5]);
      expect(tilesOf(pick(field([5, ripe("carrot")], [6, ripe("carrot")], [7, ripe("carrot")]), knowing(partner, "shortRows")), "harvested")).toEqual([5, 6, 7]);
    });
  });

  describe("Long pour bends: a pour wets two", () => {
    const pour = { type: "use", tool: "can", tile: 4 } as const;
    const row = [4, 5, 6, 7].map((tile) => [tile, young()] as const);
    /** Left of a plot row of four, so the row runs away from the player. */
    const beside = { x: tileCenter(4).x - TILE_SIZE, z: tileCenter(4).z };
    const watered = (skills: Pick<Farm, "skills">, placed = row) => applyAction(worldFor(slot, beside, { ...field(...placed), ...skills }), slot, pour);

    test("one pour wets three tiles in a line, away from the player, for the water of one", () => {
      const wet = watered(knowing(slot, "longPour"));

      expect(tilesOf(wet, "watered")).toEqual([4, 5, 6]);
      expect(wet.farm.tiles.slice(4, 8).map((tile) => tile.watered)).toEqual([true, true, true, false]);
      expect(playerIn(wet, slot).water).toBe(CAN_USES - 1);
    });

    test("it skips what needs no water, and ends with the plot", () => {
      expect(tilesOf(watered(knowing(slot, "longPour"), [[4, young()], [5, young({ watered: true })], [6, young()]]), "watered")).toEqual([4, 6]);
      const last = applyAction(worldFor(slot, { x: tileCenter(5).x, z: tileCenter(5).z }, { ...field(...row), ...knowing(slot, "longPour") }), slot, { ...pour, tile: 6 });
      expect(tilesOf(last, "watered")).toEqual([6, 7]);
    });

    test("with only the partner knowing it, a pour wets two", () => {
      expect(tilesOf(watered(knowing(partner, "longPour")), "watered")).toEqual([4, 5]);
    });
  });

  describe("Trapper bends: only walls can be placed at night", () => {
    const SQUARE = squareAt({ x: 0, z: -3 }) ?? 0;
    const spot = squareCenter(SQUARE);
    const stock: Partial<Farm> = { walls: 1, gadgets: { glueTrap: 1, shellWall: 1 }, tech: { bigCan: 0, quickStove: 0, sprinkler: 1, turret: 1 } };
    const put = (item: Buildable, skills: Pick<Farm, "skills">, phase: Partial<Farm> = QUIET_NIGHT) =>
      applyAction(worldFor(slot, { x: spot.x + TILE_SIZE, z: spot.z }, { ...stock, ...skills, ...phase }), slot, { type: "place", item, square: SQUARE });

    test("this player lays a glue trap in the middle of a night, out of the farm's stock", () => {
      const laid = put("glueTrap", knowing(slot, "trapper"));

      expect(laid.farm.structures).toMatchObject([{ kind: "glueTrap", square: SQUARE }]);
      expect(laid.farm.gadgets.glueTrap).toBe(0);
      expect(ofType(laid, "placed")).toEqual([{ type: "placed", slot, item: "glueTrap", square: SQUARE }]);
    });

    test("nobody else does, and nothing else goes down at night but walls", () => {
      const standing = (item: Buildable, skills: Pick<Farm, "skills">) => put(item, skills).farm.structures.length;

      expect(standing("glueTrap", knowing(partner, "trapper"))).toBe(0);
      expect((["turret", "sprinkler", "wall", "shellWall"] as const).map((item) => standing(item, knowing(slot, "trapper")))).toEqual([0, 0, 1, 1]);
    });

    test("a trap put wrong can be taken up again by the same player, at night too, and still not in the morning", () => {
      const lift = (world: World, who: Slot) => applyAction({ ...world, players: world.players.map((each) => ({ ...each, x: spot.x + TILE_SIZE, z: spot.z })) }, who, { type: "pickUp", square: SQUARE });
      const laid = put("glueTrap", knowing(slot, "trapper"));

      expect(lift(laid, slot).farm.gadgets.glueTrap).toBe(1);
      expect(lift(laid, partner).farm.structures).toHaveLength(1);
      expect(put("glueTrap", knowing(slot, "trapper"), { phase: "morning" }).farm.structures).toEqual([]);
    });
  });

  describe("Green thumb bends: a crop grows a day each night", () => {
    const beside = { x: tileCenter(4).x - TILE_SIZE, z: tileCenter(4).z };
    const pumpkins = ([4, 5, 6, 7] as const).map((tile) => [tile, { ...EMPTY_TILE, crop: "pumpkin" }] as const);
    const pour = (world: World, tile: number, who = slot) => applyAction({ ...world, players: world.players.map((each) => ({ ...each, ...beside, x: tileCenter(tile).x - TILE_SIZE })) }, who, { type: "use", tool: "can", tile });
    const day = (skills: Pick<Farm, "skills">, placed: readonly (readonly [number, Tile])[] = pumpkins) => worldFor(slot, beside, { ...field(...placed), ...skills });
    const grown = (world: World) => world.farm.tiles.slice(4, 8).map((tile) => tile.grown);

    test("the first tile this player waters grows a whole day at once and is watered besides, and says so", () => {
      const wet = pour(day(knowing(slot, "greenThumb")), 4);

      expect(grown(wet)).toEqual([1, 0, 0, 0]);
      expect(wet.farm.tiles[4]?.watered).toBe(true);
      expect(ofType(wet, "watered")).toEqual([{ type: "watered", slot, tile: 4, grew: true }, { type: "watered", slot, tile: 5 }]);
    });

    test("once a morning: the next pour of the day only wets, however often the player leaves and comes back", () => {
      const first = pour(day(knowing(slot, "greenThumb")), 4);
      const again = pour({ ...first, players: worldFor(slot, beside, {}).players }, 6);

      expect(grown(again)).toEqual([1, 0, 0, 0]);
    });

    test("the next morning it is there again", () => {
      const spent = pour(day(knowing(slot, "greenThumb")), 4).farm;
      const morning = worldFor(slot, { ...beside, ready: true }, { ...spent, phase: "morning", tiles: spent.tiles.map((tile) => ({ ...tile, watered: false })) });
      const nextDay = run({ ...morning, players: morning.players.map((each) => ({ ...each, ready: true })) }, 0.05);

      expect(nextDay.farm.phase).toBe("day");
      expect(grown(pour(nextDay, 6))).toEqual([1, 0, 1, 0]);
    });

    test("a crop it ripens is judged at once, and one that is nearly grown never grows past ready", () => {
      const wet = pour(day(knowing(slot, "greenThumb"), [[4, young({ grown: CROPS.carrot.days - 0.5 })]]), 4);

      expect(wet.farm.tiles[4]).toMatchObject({ grown: CROPS.carrot.days });
      expect(wet.farm.tiles[4]?.quality).not.toBeNull();
    });

    test("without it, or when the partner waters, nothing grows, and each seat has its own", () => {
      expect(grown(pour(day(knowing(partner, "greenThumb")), 4))).toEqual([0, 0, 0, 0]);
      const both = { skills: [knowing(0, "greenThumb").skills[0], knowing(1, "greenThumb").skills[1]] } as const;
      expect(grown(pour(pour(day(both), 4), 6, partner))).toEqual([1, 0, 1, 0]);
    });
  });
});

test("a farm as the live game saved it by day, version 7, opens with nobody's Green thumb used, and a farm saved after a pour remembers it", () => {
  const opened = upgradeFarm(JSON.parse(JSON.stringify(SAVED_IN_P5)));
  expect(opened.report.greenThumbs).toBeUndefined();

  const used = { ...opened, report: { ...opened.report, greenThumbs: [1] } };
  expect(upgradeFarm(JSON.parse(JSON.stringify(used))).report.greenThumbs).toEqual([1]);
});
