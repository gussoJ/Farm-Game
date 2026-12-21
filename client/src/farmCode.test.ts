import { afterEach, expect, test, vi } from "vitest";
import { isReload } from "./farmCode";

afterEach(() => vi.unstubAllGlobals());

test("a reload of the tab that was playing goes straight back in", () => {
  expect(isReload("CARROT", "CARROT")).toBe(true);
});

test("the link to the farm played last, opened in another tab, waits for a press and takes no seat", () => {
  // Every tab of the browser knows the farm played last, so it cannot tell a reload from a second tab.
  vi.stubGlobal("localStorage", { getItem: () => "CARROT" });

  expect(isReload("CARROT", null)).toBe(false);
});

test("a link to another farm than the one this tab was playing waits for a press", () => {
  expect(isReload("TURNIP", "CARROT")).toBe(false);
});
