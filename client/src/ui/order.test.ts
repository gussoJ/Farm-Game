import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_DISHES } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { DAY_SECONDS, DUSK_SECONDS, MAX_RAISES, NIGHT_SECONDS, VAN_ARRIVES } from "../../../shared/tuning";
import { completesOrder, orderLines, orderNews, showsResult, streakText, tipFor, vanStatus } from "./order";

const viewWith = (farm: Partial<Farm>) => viewOf(testWorld({ farm }), 0);
const order = { soup: 2, sauce: 1, pie: 0 };

describe("order lines", () => {
  test("show only dishes that matter today, with what is handed over ticked off", () => {
    expect(orderLines(viewWith({ order, crate: { ...NO_DISHES, soup: 1 } }))).toEqual([
      { dish: "soup", needed: 2, done: 1, extra: 0 },
      { dish: "sauce", needed: 1, done: 0, extra: 0 },
    ]);
  });

  test("count dishes beyond the order as extra, because the van pays for those too", () => {
    expect(orderLines(viewWith({ order, crate: { soup: 3, sauce: 0, pie: 1 } }))).toEqual([
      { dish: "soup", needed: 2, done: 2, extra: 1 },
      { dish: "sauce", needed: 1, done: 0, extra: 0 },
      { dish: "pie", needed: 0, done: 0, extra: 1 },
    ]);
  });
});

describe("the van", () => {
  test("drives from 0 to 1 until it arrives", () => {
    expect(vanStatus("day", DAY_SECONDS)).toEqual({ kind: "coming", seconds: VAN_ARRIVES, progress: 0 });
    expect(vanStatus("day", DAY_SECONDS - VAN_ARRIVES / 2)).toMatchObject({ kind: "coming", progress: 0.5 });
  });

  test("then pays less every second until it leaves with the day", () => {
    const left = DAY_SECONDS - VAN_ARRIVES;
    expect(vanStatus("day", left)).toEqual({ kind: "here", seconds: left, percent: 100 });
    expect(vanStatus("day", left / 2)).toMatchObject({ kind: "here", percent: 75 });
    expect(vanStatus("day", 0)).toMatchObject({ percent: 50 });
  });

  test.each(["morning", "dusk", "night"] as const)("is away at %s", (phase) => {
    expect(vanStatus(phase, 10)).toEqual({ kind: "away" });
  });
});

test("the tip on offer is a share of the whole order, raises included", () => {
  // 2 soups and 1 sauce are worth 70.
  expect(tipFor(viewWith({ order }))).toBe(14);
  expect(tipFor(viewWith({ order, raises: 5 }))).toBe(21);
  expect(tipFor(viewWith({ order, report: { ...viewWith({}).report, tips: 9 } }))).toBe(14);
});

test("only the dish that fills the last gap completes the order", () => {
  expect(completesOrder(viewWith({ order, crate: { ...NO_DISHES, soup: 2 } }), "soup")).toBe(false);
  expect(completesOrder(viewWith({ order, crate: { soup: 2, sauce: 1, pie: 0 } }), "sauce")).toBe(true);
  expect(completesOrder(viewWith({ order, crate: { soup: 3, sauce: 1, pie: 0 } }), "soup")).toBe(false);
});

describe("the streak", () => {
  test("says how many full orders are missing for a raise", () => {
    expect(streakText({ streak: 0, raises: 0 })).toBe("3 full orders in a row raise the pay");
    expect(streakText({ streak: 1, raises: 1 })).toBe("2 more in a row for a raise");
    expect(streakText({ streak: 2, raises: 0 })).toBe("1 more for a raise");
  });

  test("stops promising raises at the cap", () => {
    expect(streakText({ streak: 1, raises: MAX_RAISES })).toBe("Top pay reached");
  });
});

describe("the day's result", () => {
  test("is shown as dusk begins, and folded away before the night", () => {
    expect(showsResult("dusk", DUSK_SECONDS)).toBe(true);
    expect(showsResult("dusk", 1)).toBe(false);
    expect(showsResult("night", NIGHT_SECONDS)).toBe(false);
    expect(showsResult("day", 10)).toBe(false);
  });
});

describe("what brings the whole order card back", () => {
  const at = (secondsLeft: number, farm: Partial<Farm> = {}) => {
    const view = viewWith({ order, secondsLeft, ...farm });
    return orderNews(view, vanStatus("day", secondsLeft));
  };

  test("is a dish handed over, the van coming close, and its arrival, but never the clock alone", () => {
    expect(at(DAY_SECONDS - 10)).toBe(at(DAY_SECONDS - 20));
    expect(at(DAY_SECONDS - 10, { crate: { ...NO_DISHES, soup: 1 } })).not.toBe(at(DAY_SECONDS - 10));
    expect(at(DAY_SECONDS - VAN_ARRIVES + 10)).not.toBe(at(DAY_SECONDS - 10));
    expect(at(DAY_SECONDS - VAN_ARRIVES - 5)).not.toBe(at(DAY_SECONDS - VAN_ARRIVES + 10));
    expect(at(40)).toBe(at(30));
  });
});
