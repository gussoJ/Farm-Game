import { describe, expect, test } from "vitest";
import { EMPTY_TILE, type Tile } from "../../../shared/state";
import { tileLine } from "./tileLine";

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

  test("says nothing off the field", () => {
    expect(tileLine(plot(), 40, "carrot")).toBeNull();
  });
});
