import { expect, test, vi } from "vitest";
import { DEFAULT_LOOKS, type Look, RARES } from "../../../shared/looks";
import { newPlayer, type Player } from "../../../shared/state";
import { canSeeOneself, createVisit, rareWords } from "./mirror";

const SUIT: Look = [0, 7, 7, 7, 4, 3, 1, 9, 0];
const setUp = () => {
  const side = { onTry: vi.fn(), onWear: vi.fn() };
  return { side, visit: createVisit(side) };
};

test("every look tried on is shown at once, and only the last one is sent, on leaving", () => {
  const { side, visit } = setUp();
  visit.come(DEFAULT_LOOKS[0], DEFAULT_LOOKS[0]);
  visit.tryOn(DEFAULT_LOOKS[1]);
  visit.tryOn(SUIT);
  expect(side.onTry.mock.calls).toEqual([[DEFAULT_LOOKS[1], DEFAULT_LOOKS[1]], [SUIT, SUIT]]);
  expect(side.onWear).not.toHaveBeenCalled();

  visit.leave();
  visit.leave();

  expect(side.onWear).toHaveBeenCalledExactlyOnceWith(SUIT);
});

test("whoever leaves as they came sends nothing, however much they tried on", () => {
  const { side, visit } = setUp();
  visit.come(SUIT, SUIT);
  visit.leave();
  visit.come(SUIT, SUIT);
  visit.tryOn(DEFAULT_LOOKS[0]);
  visit.tryOn([...SUIT]);
  visit.leave();

  expect(side.onWear).not.toHaveBeenCalled();
});

test("on a farm where a find was not found, what is tried on is shown, and what is kept still has the find", () => {
  const { side, visit } = setUp();
  const horned: Look = [0, 7, 7, 7, 4, 3, 1, 9, 1];
  const blue: Look = [0, 7, 7, 7, 4, 3, 5, 9, 0];

  visit.come(SUIT, horned);
  visit.tryOn(blue);
  visit.leave();

  expect(side.onTry).toHaveBeenCalledExactlyOnceWith(blue, [0, 7, 7, 7, 4, 3, 5, 9, 1]);
  expect(side.onWear).toHaveBeenCalledExactlyOnceWith(blue);
});

test("the line under the rows counts the player's own finds, and says how to have more", () => {
  expect(rareWords(["plunger", "pegLeg", "chickenSuit"])).toBe("3 of 11 rare things found. Pests drop them, now and then.");
  expect(rareWords([])).toBe("0 of 11 rare things found. Pests drop them, now and then.");
  expect(rareWords(RARES)).toBe("All 11 rare things found.");
});

test("the mirror works in the morning, by day and at dusk, not at night, and not on a server from before looks", () => {
  const ann = newPlayer(0, "Ann");
  const { look, ...older } = ann;
  const told: Partial<Player> = older;

  expect(look).toEqual(DEFAULT_LOOKS[0]);
  expect((["morning", "day", "dusk", "night"] as const).map((phase) => canSeeOneself(phase, ann))).toEqual([true, true, true, false]);
  expect(canSeeOneself("day", told)).toBe(false);
});
