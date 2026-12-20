import { describe, expect, it } from "vitest";
import type { View } from "../../shared/snapshot";
import { EMPTY_TILE, NO_CROPS, NO_SEEDS, type Tile } from "../../shared/state";
import { SOIL, TILE_COUNT } from "../../shared/tuning";
import { feedTarget, isCompostWanted, sowableFor, topsToSpare } from "./sowing";

const field = (placed: Readonly<Record<number, Partial<Tile>>>): readonly Tile[] =>
  Array.from({ length: TILE_COUNT }, (_, index) => ({ ...EMPTY_TILE, ...placed[index] }));
const farm = (more: Partial<View>) => ({ tiles: field({}), seeds: NO_SEEDS, compost: 0, byproducts: NO_CROPS, ...more }) as unknown as View;
const seeds = { ...NO_SEEDS, carrot: 5, tomato: 5 };

describe("what the play script's player sows", () => {
  it("lines a crop up into a row, beside the crop it likes, and not where it grew last", () => {
    // Tiles 0 to 3 are the back row of plot A; 4 is right in front of 0.
    expect(sowableFor(farm({ seeds, tiles: field({ 0: { crop: "carrot" } }) }), 1)).toBe("carrot");
    expect(sowableFor(farm({ seeds, tiles: field({ 0: { crop: "carrot" } }) }), 4)).toBe("tomato");
    expect(sowableFor(farm({ seeds, tiles: field({ 0: { crop: "carrot" }, 1: { last: "carrot" } }) }), 1)).toBe("tomato");
  });

  it("puts one marigold in a plot, beside its crops, once there are marigold seeds", () => {
    const tomatoes = field({ 0: { crop: "tomato" }, 1: { crop: "tomato" } });
    expect(sowableFor(farm({ seeds: { ...seeds, marigold: 2 }, tiles: tomatoes }), 4)).toBe("marigold");
    expect(sowableFor(farm({ seeds: { ...seeds, marigold: 2 }, tiles: field({ 0: { crop: "carrot" } }) }), 4)).toBe("marigold");
    expect(sowableFor(farm({ seeds: { ...seeds, marigold: 2 }, tiles: field({ 0: { crop: "carrot" } }) }), 10)).not.toBe("marigold");
    const guarded = field({ 0: { crop: "tomato" }, 5: { guard: { kind: "marigold", uses: 1 } } });
    expect(sowableFor(farm({ seeds: { ...seeds, marigold: 2 }, tiles: guarded }), 4)).not.toBe("marigold");
  });

  it("sows nothing without seeds", () => {
    expect(sowableFor(farm({}), 0)).toBeNull();
  });

  it("spreads compost on the closest growing crop that is not on rich soil, once a day", () => {
    const tiles = field({ 0: { crop: "carrot", soil: SOIL.most }, 1: { crop: "carrot", composted: true, soil: 1 }, 2: { crop: "carrot", grown: 2 }, 30: { crop: "carrot" } });
    expect(feedTarget(farm({ tiles, compost: 1 }), { x: -5.6, z: -0.7 })).toBe(30);
    expect(feedTarget(farm({ tiles: field({ 0: { crop: "carrot", soil: SOIL.most } }), compost: 1 }), { x: 0, z: 0 })).toBeNull();
  });

  it("spreads compost first on the youngest crop, which crows leave for the ripest, even if another is nearer", () => {
    const tiles = field({ 30: { crop: "carrot", grown: 1 }, 0: { crop: "carrot" } });
    // Tile 30 is in plot C, a step from the player; tile 0 is across the farm.
    expect(feedTarget(farm({ tiles, compost: 1 }), { x: -4.9, z: 7 })).toBe(0);
  });

  it("makes baskets in one go at the heap, as many as there are crops to spread them on", () => {
    const tiles = field({ 0: { crop: "carrot" }, 1: { crop: "carrot" } });
    const tops = { ...NO_CROPS, carrot: 16 };
    expect(isCompostWanted(farm({ tiles, compost: 1, byproducts: tops }))).toBe(true);
    expect(isCompostWanted(farm({ tiles, compost: 2, byproducts: tops }))).toBe(false);
    expect(isCompostWanted(farm({ tiles, compost: 0, byproducts: { ...NO_CROPS, carrot: 11 } }))).toBe(false);
  });

  it("keeps a night's worth of tops for its weapons and makes compost of the rest", () => {
    expect(topsToSpare({ ...NO_CROPS, carrot: 11, tomato: 9 })).toBe(false);
    expect(topsToSpare({ ...NO_CROPS, carrot: 12, tomato: 9 })).toBe(true);
  });
});
