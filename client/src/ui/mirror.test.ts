import { expect, test, vi } from "vitest";
import { DEFAULT_LOOKS, type Look } from "../../../shared/looks";
import { newPlayer, type Player } from "../../../shared/state";
import { canSeeOneself, createVisit } from "./mirror";

const SUIT: Look = [0, 7, 7, 7, 4, 3, 1, 9];
const setUp = () => {
  const side = { onTry: vi.fn(), onWear: vi.fn() };
  return { side, visit: createVisit(side) };
};

test("every look tried on is shown at once, and only the last one is sent, on leaving", () => {
  const { side, visit } = setUp();
  visit.come(DEFAULT_LOOKS[0]);
  visit.tryOn(DEFAULT_LOOKS[1]);
  visit.tryOn(SUIT);
  expect(side.onTry.mock.calls).toEqual([[DEFAULT_LOOKS[1]], [SUIT]]);
  expect(side.onWear).not.toHaveBeenCalled();

  visit.leave();
  visit.leave();

  expect(side.onWear).toHaveBeenCalledExactlyOnceWith(SUIT);
});

test("whoever leaves as they came sends nothing, however much they tried on", () => {
  const { side, visit } = setUp();
  visit.come(SUIT);
  visit.leave();
  visit.come(SUIT);
  visit.tryOn(DEFAULT_LOOKS[0]);
  visit.tryOn([...SUIT]);
  visit.leave();

  expect(side.onWear).not.toHaveBeenCalled();
});

test("the mirror works by day and at dusk, not at night, and not on a server from before looks", () => {
  const ann = newPlayer(0, "Ann");
  const { look, ...older } = ann;
  const told: Partial<Player> = older;

  expect(look).toEqual(DEFAULT_LOOKS[0]);
  expect((["day", "dusk", "night"] as const).map((phase) => canSeeOneself(phase, ann))).toEqual([true, true, false]);
  expect(canSeeOneself("day", told)).toBe(false);
});
