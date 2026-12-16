import { expect, test } from "vitest";
import { newPlayer } from "../../../shared/state";
import { COOK_SECONDS, DONE_SECONDS, KITCHEN, WARNING_SECONDS } from "../../../shared/tuning";
import { kitchenLoops, smoothed } from "./kitchen";

const pot = (seconds: number) => ({ dish: "soup", seconds }) as const;
const ann = newPlayer(0, "Ann");
const bob = newPlayer(1, "Bob");
const WARNING_STARTS = COOK_SECONDS + DONE_SECONDS;

test("an idle kitchen is silent", () => {
  expect(kitchenLoops([null, null], [ann, bob])).toEqual({ chop: null, sizzle: null, alarm: null });
});

test("whoever is chopping, the knife is heard at the board", () => {
  for (const players of [[{ ...ann, chopping: pot(1) }, bob], [ann, { ...bob, chopping: pot(1) }]]) {
    expect(kitchenLoops([null, null], players).chop).toEqual(KITCHEN.board);
  }
});

test("a stove sizzles until its dish is done, then waits quietly", () => {
  expect(kitchenLoops([null, pot(0)], [ann, bob]).sizzle).toEqual(KITCHEN.stoves[1]);
  expect(kitchenLoops([null, pot(COOK_SECONDS)], [ann, bob])).toEqual({ chop: null, sizzle: null, alarm: null });
});

test("the alarm starts with the warning, and runs until the server takes the burnt dish away", () => {
  const alarmAt = (seconds: number) => kitchenLoops([pot(seconds), null], [ann, bob]).alarm;

  expect(alarmAt(WARNING_STARTS - 0.01)).toBeNull();
  expect(alarmAt(WARNING_STARTS)).toEqual(KITCHEN.stoves[0]);
  // The clock here can run a little ahead of the server's. Stopping early would make the alarm stutter.
  expect(alarmAt(WARNING_STARTS + WARNING_SECONDS + 0.1)).toEqual(KITCHEN.stoves[0]);
});

test("one stove can sizzle while the other raises the alarm", () => {
  expect(kitchenLoops([pot(WARNING_STARTS), pot(3)], [ann, bob])).toEqual({
    chop: null,
    sizzle: KITCHEN.stoves[1],
    alarm: KITCHEN.stoves[0],
  });
});

test("with one player gone the farm stands still, so nothing sizzles or beeps until they are back", () => {
  expect(kitchenLoops([pot(WARNING_STARTS), pot(3)], [{ ...ann, chopping: pot(1) }])).toEqual({
    chop: null,
    sizzle: null,
    alarm: null,
  });
});

test("a small correction from the server does not turn a pot's time back, so no loop stutters", () => {
  expect(smoothed([pot(12.1), null], [pot(11.9), pot(0)])).toEqual([pot(12.1), pot(0)]);
  expect(smoothed([pot(12.1), null], [pot(12.2), null])).toEqual([pot(12.2), null]);
});

test("a new dish on the same stove starts from its own time", () => {
  expect(smoothed([pot(21), null], [pot(0.2), null])).toEqual([pot(0.2), null]);
});
