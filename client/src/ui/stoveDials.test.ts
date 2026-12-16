import { expect, test } from "vitest";
import { newPlayer, type Pot } from "../../../shared/state";
import { COOK_SECONDS, DONE_SECONDS, KITCHEN, WARNING_SECONDS } from "../../../shared/tuning";
import { alarmFor, dialFor, showDials } from "./stoveDials";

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

test("the dials show away from the kitchen, and next to a stove only when something is about to go wrong", () => {
  const cook = { ...newPlayer(0, "One"), x: KITCHEN.stoves[0].x, z: KITCHEN.stoves[0].z + 1 };
  const farmer = { ...cook, x: 0, z: 2 };
  const cooking = [dialFor(pot(3), false), dialFor(null, false)];
  const burning = [dialFor(pot(COOK_SECONDS + DONE_SECONDS + 1), false), dialFor(null, false)];

  expect(showDials(cooking, farmer)).toBe(true);
  expect(showDials(cooking, cook)).toBe(false);
  expect(showDials(burning, cook)).toBe(true);
  expect(showDials([dialFor(null, false), dialFor(null, false)], farmer)).toBe(false);
});

test("the alarm names every dish in trouble, so a second one is not missed while the first still smokes", () => {
  const warning = dialFor(pot(COOK_SECONDS + DONE_SECONDS + 1), false);
  const burnt = dialFor(null, true);
  const fine = dialFor(pot(1), false);

  expect(alarmFor([{ dish: "soup", dial: burnt }, { dish: "pie", dial: fine }])).toBe("Carrot Soup burnt.");
  expect(alarmFor([{ dish: "soup", dial: burnt }, { dish: "pie", dial: warning }])).toBe("Carrot Soup burnt. Pumpkin Pie is about to burn.");
  expect(alarmFor([{ dish: "soup", dial: fine }, { dish: null, dial: fine }])).toBe("");
});
