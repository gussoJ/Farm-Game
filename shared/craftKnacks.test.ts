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
});
