// What the four knacks of craft do on the farm (docs/SKILLS.md, section 3), for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { squareAt, squareCenter } from "./field";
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
});
