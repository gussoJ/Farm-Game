import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOOKS, type Look } from "../../shared/looks";
import { foundAt, identityFor, rememberFound, savedLook, saveLook } from "./identity";

const SUIT: Look = [0, 7, 7, 7, 4, 3, 1, 9, 0];
let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

test("a browser that never chose keeps no look, so its seat decides", () => {
  expect(savedLook()).toBeUndefined();
  expect(JSON.stringify(identityFor("Gus"))).not.toContain("look");
});

test("the look is read again at every join, so a new connection brings what the mirror chose", () => {
  const identity = identityFor("Gus");
  saveLook(DEFAULT_LOOKS[1]);
  expect({ ...identity }).toMatchObject({ name: "Gus", look: DEFAULT_LOOKS[1] });

  saveLook(SUIT);

  expect({ ...identity }).toMatchObject({ look: SUIT });
});

test("something else in its place in the browser counts as no look", () => {
  stored.set("farm-look", "{not json");
  expect(savedLook()).toBeUndefined();
});

test("what a seat found is kept by the farm's code, for the title to offer", () => {
  rememberFound("CARROT", ["plunger"]);
  rememberFound("TOMATO", ["pegLeg", "whoopee"]);
  rememberFound("CARROT", ["plunger", "gimpSuit"]);

  expect(foundAt("CARROT")).toEqual(["plunger", "gimpSuit"]);
  expect(foundAt("TOMATO")).toEqual(["pegLeg", "whoopee"]);
  expect([foundAt("TURNIP"), foundAt(null)]).toEqual([[], []]);
});

test("only things the game knows are read back, whatever stands in the browser", () => {
  stored.set("farm-found", JSON.stringify({ CARROT: ["plunger", "a kilt", 7], TOMATO: "all" }));
  expect([foundAt("CARROT"), foundAt("TOMATO")]).toEqual([["plunger"], []]);

  stored.set("farm-found", "{not json");
  expect(foundAt("CARROT")).toEqual([]);
  rememberFound("CARROT", ["pegLeg"]);
  expect(foundAt("CARROT")).toEqual(["pegLeg"]);
});
