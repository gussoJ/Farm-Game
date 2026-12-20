import { describe, expect, test } from "vitest";
import { EMPTY_TILE, type Tile } from "../../../shared/state";
import { lineWords, tileLine } from "./tileLine";

const plot = (sides: Readonly<Record<number, Partial<Tile>>> = {}, here: Partial<Tile> = {}): readonly Tile[] =>
  Array.from({ length: 12 }, (_, index) => ({ ...EMPTY_TILE, ...(index === 0 ? here : sides[index]) }));

describe("the line beside a tile", () => {
  test("says how rich the soil is", () => {
    expect(tileLine(plot({}, { soil: 0 }), 0, "carrot")?.soil).toBe(0);
    expect(tileLine(plot({}, { soil: 3 }), 0, "compost")?.soil).toBe(3);
  });

  test("says whether the chosen crop would like its neighbors, and what it wants", () => {
    expect(tileLine(plot({ 1: { crop: "tomato" } }), 0, "carrot")?.neighbors).toEqual({ liked: true, wants: "tomato" });
    expect(tileLine(plot(), 0, "carrot")?.neighbors).toEqual({ liked: false, wants: "tomato" });
    expect(tileLine(plot({ 1: { guard: { kind: "marigold", uses: 1 } } }), 0, "tomato")?.neighbors).toEqual({ liked: true, wants: "marigold" });
  });

  test("warns when the same crop grew there last time, and has no neighbors for compost or defensive plants", () => {
    expect(tileLine(plot({}, { last: "carrot" }), 0, "carrot")?.tires).toBe(true);
    expect(tileLine(plot({}, { last: "tomato" }), 0, "carrot")?.tires).toBe(false);
    expect(tileLine(plot(), 0, "compost")?.neighbors).toBeNull();
    expect(tileLine(plot(), 0, "marigold")?.neighbors).toBeNull();
  });

  test("a tile with a crop speaks of that crop, whatever is in hand", () => {
    expect(tileLine(plot({ 1: { crop: "tomato" } }, { crop: "carrot" }), 0, null)?.neighbors).toEqual({ liked: true, wants: "tomato" });
    expect(tileLine(plot({}, { crop: "pumpkin" }), 0, "tomato")?.neighbors).toEqual({ liked: false, wants: "carrot" });
  });

  test("with nothing to sow in hand, a bare tile or a defensive plant tells only its soil", () => {
    expect(tileLine(plot({}, { soil: 1 }), 0, null)).toEqual({ soil: 1, neighbors: null, tires: false, dry: false, good: false, richer: false });
    expect(tileLine(plot({ 1: { crop: "carrot" } }, { guard: { kind: "marigold", uses: 1 } }), 0, "carrot")?.neighbors).toBeNull();
  });

  test("says when a growing crop missed a watering, and when everything is set for a good one", () => {
    const dark = { crop: "carrot", soil: 2 } as const;
    expect(tileLine(plot({ 1: { crop: "tomato" } }, { ...dark, dry: true }), 0, null)).toMatchObject({ dry: true, good: false });
    expect(tileLine(plot({ 1: { crop: "tomato" } }, dark), 0, null)).toMatchObject({ dry: false, good: true });
    expect(tileLine(plot({}, dark), 0, null)?.good).toBe(false);
  });

  test("says when only richer soil stands between a growing crop and a good one", () => {
    const paired = (soil: number) => tileLine(plot({ 1: { crop: "tomato" } }, { crop: "carrot", soil }), 0, null);
    const plain = paired(1);
    expect(plain).toMatchObject({ good: false, richer: true });
    expect(plain && lineWords(plain)).toBe("Likes the tomatoes. Rich soil would make it good");
    expect(paired(2)).toMatchObject({ good: true, richer: false });
    expect(tileLine(plot({}, { crop: "carrot", soil: 0, dry: true }), 0, null)?.richer).toBe(false);
    expect(tileLine(plot({ 1: { crop: "tomato" } }, { crop: "carrot", soil: 1, grown: 2 }), 0, null)?.richer).toBe(false);
  });

  test("says nothing off the field", () => {
    expect(tileLine(plot(), 40, "carrot")).toBeNull();
  });
});
