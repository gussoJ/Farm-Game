import { expect, test } from "vitest";
import type { Pot } from "../../../shared/state";
import { COOK_SECONDS, DONE_SECONDS, WARNING_SECONDS } from "../../../shared/tuning";
import { alarmFor, cardFor, dialFor, shownGroups, showDials } from "./stoveDials";

const pot = (seconds: number): Pot => ({ dish: "soup", seconds });
const burnsAt = COOK_SECONDS + DONE_SECONDS + WARNING_SECONDS;

test("the ring fills while a dish cooks and counts down the seconds", () => {
  expect(dialFor(pot(0), false)).toEqual({ stage: "cooking", ring: 0, label: `${COOK_SECONDS} s` });
  expect(dialFor(pot(COOK_SECONDS / 2), false)).toMatchObject({ stage: "cooking", ring: 0.5, label: `${COOK_SECONDS / 2} s` });
});

test("once done, the ring empties toward the moment it burns, and says so in words", () => {
  expect(dialFor(pot(COOK_SECONDS), false)).toEqual({ stage: "done", ring: 1, label: "Done" });
  const warning = dialFor(pot(COOK_SECONDS + DONE_SECONDS), false);
  expect(warning).toMatchObject({ stage: "warning", label: "Take it off!" });
  expect(warning.ring).toBeCloseTo(WARNING_SECONDS / (DONE_SECONDS + WARNING_SECONDS));
  expect(dialFor(pot(burnsAt - 0.01), false).ring).toBeCloseTo(0, 1);
});

test("a dish that just burnt stays visible as burnt, until the stove is used again", () => {
  expect(dialFor(null, true)).toEqual({ stage: "burnt", ring: 0, label: "Burnt" });
  expect(dialFor(pot(1), true).stage).toBe("cooking");
  // The client counts ahead, so it can reach the end just before the server says so.
  expect(dialFor(pot(burnsAt + 1), false).stage).toBe("burnt");
  expect(dialFor(null, false)).toEqual({ stage: "empty", ring: 0, label: "Free" });
});

test("the dials show whenever a stove in use cannot be seen, and never double up with the rings over the pots", () => {
  const cooking = [dialFor(pot(3), false), dialFor(null, false)];
  const idle = [dialFor(null, false), dialFor(null, false)];

  expect(showDials(cooking, false)).toBe(true);
  expect(showDials([dialFor(null, true), dialFor(null, false)], false)).toBe(true);
  expect(showDials(cooking, true)).toBe(false);
  expect(showDials(idle, false)).toBe(false);
});

test("the alarm names every dish in trouble, so a second one is not missed while the first still smokes", () => {
  const warning = dialFor(pot(COOK_SECONDS + DONE_SECONDS + 1), false);
  const burnt = dialFor(null, true);
  const fine = dialFor(pot(1), false);

  expect(alarmFor([{ dish: "soup", dial: burnt }, { dish: "pie", dial: fine }])).toBe("Carrot Soup burnt.");
  expect(alarmFor([{ dish: "soup", dial: burnt }, { dish: "pie", dial: warning }])).toBe("Carrot Soup burnt. Pumpkin Pie is about to burn.");
  expect(alarmFor([{ dish: "soup", dial: fine }, { dish: null, dial: fine }])).toBe("");
});

test("the kitchen's dials and the barn's show apart, each only while its own stoves are out of sight", () => {
  const dials = [dialFor(pot(3), false), dialFor(null, false), dialFor(pot(5), false)];
  const seesOnly = (seen: number) => (stoves: readonly number[]) => stoves.includes(seen);

  expect(shownGroups(dials, seesOnly(0))).toEqual([false, true]);
  expect(shownGroups(dials, seesOnly(2))).toEqual([true, false]);
  expect(shownGroups([dials[0], dials[1], dialFor(null, false)], () => false)).toEqual([true, false]);
});

test("each dial's hover card names the dish and says what to do about it", () => {
  expect(cardFor("soup", dialFor(pot(COOK_SECONDS - 4), false))).toBe("Carrot Soup is cooking, done in 4 s");
  expect(cardFor("pie", dialFor(pot(COOK_SECONDS), false))).toBe("Pumpkin Pie is done. Take it off before it burns");
  expect(cardFor("sauce", dialFor(pot(COOK_SECONDS + DONE_SECONDS + 1), false))).toBe("Tomato Sauce is about to burn. Take it off now");
  expect(cardFor("soup", dialFor(null, true))).toBe("Carrot Soup burnt. The stove is free again");
  expect(cardFor(null, dialFor(null, false))).toBe("This stove is free");
});
