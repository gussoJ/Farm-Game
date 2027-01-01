import { expect, test } from "vitest";
import { nextTab } from "./tabs";

const row = (...hidden: boolean[]) => hidden.map((isHidden) => ({ hidden: isHidden }));

test("an arrow key goes to the next tab and round the end", () => {
  expect([nextTab(row(false, false, false), 2, 1), nextTab(row(false, false, false), 0, -1)]).toEqual([0, 2]);
});

test("an arrow key passes over the tabs that are not shown, as in the morning's book", () => {
  const morning = row(true, false, true, false);

  expect([nextTab(morning, 1, 1), nextTab(morning, 3, 1), nextTab(morning, 1, -1)]).toEqual([3, 1, 3]);
});
