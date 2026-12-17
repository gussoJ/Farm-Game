import { afterEach, expect, test, vi } from "vitest";
import { trackMovement } from "./input";
import { fakeWindow } from "./testWindow";

afterEach(() => vi.unstubAllGlobals());

function setUp() {
  const keys = fakeWindow();
  const moved = vi.fn();
  const game = new AbortController();
  return { keys, moved, game, movement: trackMovement(moved, game.signal) };
}

test("pausing lets go of held keys, and keys do nothing until it ends", () => {
  const { keys, moved, movement } = setUp();
  keys.press("KeyD");

  movement.setPaused(true);
  keys.press("KeyW");

  expect(moved.mock.calls).toEqual([[{ x: 1, z: 0 }], [{ x: 0, z: 0 }]]);
  expect(movement.direction()).toEqual({ x: 0, z: 0 });
  movement.setPaused(false);
  keys.press("KeyW");
  expect(movement.direction()).toEqual({ x: 0, z: -1 });
});

test("once the game is left, keys are not heard any more", () => {
  const { keys, moved, game } = setUp();

  game.abort();
  keys.press("KeyD");

  expect(moved).not.toHaveBeenCalled();
});

test("typing a name does not walk the farmer around", () => {
  const { keys, moved } = setUp();

  keys.type("KeyW");
  keys.type("KeyA");

  expect(moved).not.toHaveBeenCalled();
});

test("Shift is reported when it goes down and when it comes up, and on letting go of everything", () => {
  const keys = fakeWindow();
  const sprint = vi.fn();
  const movement = trackMovement(vi.fn(), new AbortController().signal, sprint);

  keys.press("ShiftLeft");
  keys.press("KeyD");
  movement.setPaused(true);

  expect(sprint.mock.calls).toEqual([[true], [false]]);
});
