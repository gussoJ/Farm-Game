import { afterEach, expect, test, vi } from "vitest";
import { createControls } from "./controls";
import { fakeWindow } from "./testWindow";

afterEach(() => vi.unstubAllGlobals());

function setUp() {
  const keys = fakeWindow();
  const send = vi.fn();
  const game = new AbortController();
  const canvas = new EventTarget() as HTMLCanvasElement;
  return { keys, send, game, controls: createControls({ canvas, send, groundAt: () => null, signal: game.signal }) };
}

test("pausing lets go of the interact key", () => {
  const { keys, send, controls } = setUp();
  keys.press("KeyE");

  controls.setPaused(true);

  expect(send).toHaveBeenCalledExactlyOnceWith({ type: "interact", down: false, tile: null, dish: null });
});

test("tool keys work, but not while paused or after the game is left", () => {
  const { keys, send, game, controls } = setUp();
  controls.setPaused(true);
  keys.press("Digit2");
  expect(send).not.toHaveBeenCalled();

  controls.setPaused(false);
  keys.press("Digit2");
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: "tool", tool: "can" });

  game.abort();
  keys.press("Digit3");
  expect(send).toHaveBeenCalledTimes(1);
});
