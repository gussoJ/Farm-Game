import { describe, expect, test } from "vitest";
import { EMPTY_TILE, type Tile } from "../../../shared/state";
import { createTipMemory } from "./tipMemory";
import { ADVICE_TIMES, createMeetings, READ_MS, said, showAs, tileLine, type TileLine } from "./tileLine";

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
    expect(tileLine(plot({}, { soil: 1 }), 0, null)).toEqual({ soil: 1, crop: null, neighbors: null, tires: false, dry: false, good: false, richer: false, golden: false });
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
    expect(plain && said(plain)?.words).toBe("Rich soil would make it good");
    expect(paired(2)).toMatchObject({ good: true, richer: false, golden: false });
    expect(tileLine(plot({}, { crop: "carrot", soil: 0, dry: true }), 0, null)?.richer).toBe(false);
    expect(tileLine(plot({ 1: { crop: "tomato" } }, { crop: "carrot", soil: 1, grown: 2 }), 0, null)?.richer).toBe(false);
  });

  test("says nothing off the field", () => {
    expect(tileLine(plot(), 40, "carrot")).toBeNull();
  });
});

describe("what the line says", () => {
  const quiet: TileLine = { soil: 2, crop: "carrot", neighbors: null, tires: false, dry: false, good: false, richer: false, golden: false };
  const wants = { liked: false, wants: "tomato" } as const;
  const likes = { liked: true, wants: "tomato" } as const;

  test("is one sentence, never two: the most pressing wins", () => {
    const all = { ...quiet, neighbors: wants, dry: true, richer: true, tires: true };

    expect(said(all)).toEqual({ kind: "dry", words: "Missed a watering", icon: "water.svg" });
    expect(said({ ...all, dry: false })?.words).toBe("Same as last time, tires the soil");
    expect(said({ ...all, dry: false, tires: false })?.words).toBe("Wants tomatoes beside it");
    expect(said({ ...quiet, neighbors: likes, richer: true })?.words).toBe("Rich soil would make it good");
    expect(said({ ...quiet, neighbors: likes })?.words).toBe("Likes the tomatoes");
    expect(said(quiet)).toBeNull();
  });

  test("each advice has the game's own picture for its mark", () => {
    expect(said({ ...quiet, neighbors: wants })).toMatchObject({ kind: "wants", icon: "tomato.png" });
    expect(said({ ...quiet, neighbors: { liked: true, wants: "marigold" } })).toMatchObject({ kind: "likes", icon: "marigold.png" });
    expect(said({ ...quiet, richer: true })).toMatchObject({ kind: "richer", icon: "compost.png" });
    expect(said({ ...quiet, crop: "pumpkin", tires: true })).toMatchObject({ kind: "tires", icon: "pumpkin.png" });
  });

  test("while planting, advice is in words the first three times it is met and a mark after that", () => {
    expect(ADVICE_TIMES).toBe(3);
    expect(showAs("wants", true, false, 0)).toBe("words");
    expect(showAs("wants", true, false, 2)).toBe("words");
    expect(showAs("wants", true, false, 3)).toBe("mark");
    expect(showAs("tires", true, false, 9)).toBe("mark");
  });

  test("a warning that can still be mended today stays in words however often it was seen", () => {
    expect(showAs("dry", true, false, 99)).toBe("words");
  });

  test("the words behind a mark come back when the pointer rests on the tile, as on a hover card", () => {
    expect(showAs("wants", true, true, 3)).toBe("words");
  });

  test("without seeds in hand the line waits for the pointer to rest, and then says its sentence", () => {
    expect(showAs("wants", false, false, 0)).toBe("none");
    expect(showAs("dry", false, false, 0)).toBe("none");
    expect(showAs("wants", false, true, 9)).toBe("words");
  });
});

describe("meeting an advice", () => {
  const storage = () => {
    const kept = new Map<string, string>();
    return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  };

  test("counts once when its words were up long enough to read and then went away", () => {
    const memory = createTipMemory(storage());
    const meet = createMeetings(memory);

    meet("wants", 0);
    meet("wants", READ_MS / 2);
    meet("wants", READ_MS + 10);
    expect(memory.met("wants")).toBe(0);
    meet(null, READ_MS + 20);

    expect(memory.met("wants")).toBe(1);
  });

  test("a whole row planted under the same advice is one meeting, and a glance is none", () => {
    const memory = createTipMemory(storage());
    const meet = createMeetings(memory);

    for (let ms = 0; ms <= 6000; ms += 100) meet("wants", ms);
    meet("tires", 6100);
    meet(null, 6200);

    expect(memory.met("wants")).toBe(1);
    expect(memory.met("tires")).toBe(0);
  });
});

describe("a golden seed", () => {
  test("is said of its tile in words, whatever else could be, and the star says it ripens fine", () => {
    const dry = tileLine(plot({}, { crop: "carrot", soil: 0, dry: true, golden: true }), 0, null);

    expect(dry).toMatchObject({ golden: true, good: true });
    expect(dry && said(dry)?.kind).toBe("golden");
    expect(showAs("golden", true, false, 99)).toBe("words");
  });

  test("is said before it is planted while one is next in hand, and not of a crop from a plain seed or of a defensive plant", () => {
    expect(tileLine(plot(), 0, "carrot", true)?.golden).toBe(true);
    expect(tileLine(plot({}, { crop: "tomato" }), 0, "carrot", true)?.golden).toBe(false);
    expect(tileLine(plot(), 0, "marigold", true)?.golden).toBe(false);
  });
});
