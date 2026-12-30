import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOOKS, type Look } from "../../shared/looks";
import { identityFor, savedLook, saveLook } from "./identity";

const SUIT: Look = [0, 7, 7, 7, 4, 3, 1, 9];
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
