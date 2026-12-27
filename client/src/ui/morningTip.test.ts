import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { NEW_BOOK, NEW_NIGHT } from "../../../shared/book";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TILE, type Farm, type GameEvent, type Tile } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { TIPS } from "../tips";
import { chooseTip, happenedIn, happenedYesterday, tipToday } from "./morningTip";
import { createTipMemory } from "./tipMemory";
import { seenTips } from "./tipsPage";

function fakeStorage(saved: Readonly<Record<string, string>> = {}) {
  const kept = new Map(Object.entries(saved));
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, next: string) => void kept.set(key, next) };
}
const morning = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm: { phase: "morning", day: 3, ...farm } }), 0);
const field = (...tiles: readonly Partial<Tile>[]): Farm["tiles"] => tiles.map((tile) => ({ ...EMPTY_TILE, ...tile }));
const ids = (tips: readonly { readonly id: string }[]) => tips.map(({ id }) => id);

describe("the list of tips", () => {
  test("holds about twenty, each with a name of its own and one of the game's pictures", () => {
    expect(TIPS.length).toBeGreaterThanOrEqual(18);
    expect(TIPS.length).toBeLessThanOrEqual(26);
    expect(new Set(ids(TIPS)).size).toBe(TIPS.length);
    for (const { icon } of TIPS) expect(existsSync(`client/public/assets/icons/${icon}`), icon).toBe(true);
  });

  test("each is one or two short sentences of plain words", () => {
    for (const { id, text } of TIPS) {
      expect(text.split(/\s+/).length, id).toBeLessThanOrEqual(22);
      expect(text.match(/[.!?](\s|$)/g)?.length ?? 0, id).toBeLessThanOrEqual(2);
      expect(text, id).toMatch(/[.!?]$/);
    }
  });

  test("the first mornings tell what soil, water and neighbors do", () => {
    const early = TIPS.slice(0, 4).map(({ text }) => text).join(" ");

    for (const word of ["soil", "water", "likes"]) expect(early).toContain(word);
  });

  test("has a tip for each thing that can have happened yesterday", () => {
    const after = new Set(TIPS.flatMap((tip) => tip.after ?? []));

    expect([...after].sort()).toEqual(["alone", "down", "dry", "fewStars", "noAmmo", "sameCrop", "wallBroken"]);
  });
});

describe("what happened yesterday", () => {
  test("a crop that missed its water, one planted where the same grew, and one beside nothing it likes are read off the field", () => {
    expect([...happenedYesterday(morning({ tiles: field({ crop: "carrot", dry: true }, { crop: "tomato" }) }), new Set())]).toEqual(["dry", "alone"]);
    expect(happenedYesterday(morning({ tiles: field({ crop: "carrot", last: "carrot" }) }), new Set()).has("sameCrop")).toBe(true);
    expect([...happenedYesterday(morning({ tiles: field({ crop: "carrot" }, { crop: "tomato" }, { guard: { kind: "marigold", uses: 1 } }) }), new Set())]).toEqual([]);
  });

  test("someone going down is read off the night's tally", () => {
    const book = { ...NEW_BOOK, lastNight: { ...NEW_NIGHT, downs: 1 } };

    expect([...happenedYesterday(morning({ book }), new Set())]).toEqual(["down", "fewStars"]);
  });

  test("a night under two stars is read off the tally, and a night of two is not", () => {
    const after = (lastNight: Farm["book"]["lastNight"]) => happenedYesterday(morning({ book: { ...NEW_BOOK, lastNight } }), new Set()).has("fewStars");

    expect(after({ ...NEW_NIGHT, crops: 6, lost: 3 })).toBe(true);
    expect(after({ ...NEW_NIGHT, crops: 6 })).toBe(false);
    expect(after(null)).toBe(false);
  });

  test("a wall chewed through and this player's own ammunition running dry are noted as they happen", () => {
    const broken: GameEvent = { type: "broken", square: 4 };
    const mine: GameEvent = { type: "empty", slot: 0 };
    const partners: GameEvent = { type: "empty", slot: 1 };

    expect(happenedIn(broken, 0)).toBe("wallBroken");
    expect(happenedIn(mine, 0)).toBe("noAmmo");
    expect(happenedIn(partners, 0)).toBeNull();
    expect([...happenedYesterday(morning(), new Set(["wallBroken", "noAmmo"]))]).toEqual(["wallBroken", "noAmmo"]);
  });
});

describe("the tip a morning shows", () => {
  test("comes from what happened yesterday first", () => {
    expect(chooseTip(new Set(["down"]), [])?.after).toBe("down");
    // The sign says what stars pay only once two were earned, so this tip comes before any other.
    expect(chooseTip(new Set(["dry", "down", "fewStars"]), [])?.id).toBe("stars");
    expect(chooseTip(new Set(["noAmmo", "dry"]), [])?.after).toBe("dry");
  });

  test("is the next one not yet seen, in the list's order, when yesterday gave nothing new", () => {
    const [first, second] = TIPS;
    const told = TIPS.find((tip) => tip.after === "down");

    expect(chooseTip(new Set(), [])).toBe(first);
    expect(chooseTip(new Set(), [first?.id ?? ""])).toBe(second);
    expect(chooseTip(new Set(["down"]), [told?.id ?? ""])).toBe(first);
  });

  test("is none once all are seen", () => {
    expect(chooseTip(new Set(["down"]), ids(TIPS))).toBeNull();
  });

  test("stays the same all morning, is seen once, and gives way to another the next day", () => {
    const memory = createTipMemory(fakeStorage());

    const first = tipToday(2, new Set(), memory);
    const again = tipToday(2, new Set(["down"]), memory);
    const next = tipToday(3, new Set(), memory);

    expect(first).toBe(TIPS[0]);
    expect(again).toBe(first);
    expect(next).toBe(TIPS[1]);
    expect(memory.seen()).toEqual([TIPS[1]?.id, TIPS[0]?.id]);
  });

  test("the first morning has its welcome and no tip", () => {
    const memory = createTipMemory(fakeStorage());

    expect(tipToday(1, new Set(), memory)).toBeNull();
    expect(memory.seen()).toEqual([]);
  });

  test("switched off, no tip is shown and none counts as seen", () => {
    const memory = createTipMemory(fakeStorage());
    memory.setOn(false);

    expect(tipToday(2, new Set(), memory)).toBeNull();
    expect(memory.seen()).toEqual([]);
  });
});

describe("what this browser remembers of the tips", () => {
  test("is still there next time: the tips seen newest first, the switch, and how often each advice was met", () => {
    const storage = fakeStorage();
    const memory = createTipMemory(storage);
    memory.show("good", 2);
    memory.show("water", 3);
    memory.meet("wants");
    memory.meet("wants");
    memory.setOn(false);

    const later = createTipMemory(storage);

    expect(later.seen()).toEqual(["water", "good"]);
    expect(later.today(3)).toBe("water");
    expect(later.today(4)).toBeNull();
    expect(later.met("wants")).toBe(2);
    expect(later.met("tires")).toBe(0);
    expect(later.isOn()).toBe(false);
  });

  test("starts fresh, switched on, from nothing or from damaged text", () => {
    for (const saved of [undefined, "{", "[]", '{"seen":7,"met":"x","on":"no"}']) {
      const memory = createTipMemory(fakeStorage(saved === undefined ? {} : { "farm-tips": saved }));

      expect(memory.seen()).toEqual([]);
      expect(memory.met("wants")).toBe(0);
      expect(memory.isOn()).toBe(true);
    }
  });

  test("a tip shown twice is listed once, where it was last shown", () => {
    const memory = createTipMemory(fakeStorage());
    memory.show("good", 2);
    memory.show("water", 3);
    memory.show("good", 4);

    expect(memory.seen()).toEqual(["good", "water"]);
  });
});

test("the board's page lists the tips seen, newest first, and skips one that is no longer in the list", () => {
  const memory = createTipMemory(fakeStorage());
  memory.show("good", 2);
  memory.show("gone-since", 3);
  memory.show("water", 4);

  expect(ids(seenTips(memory))).toEqual(["water", "good"]);
});
