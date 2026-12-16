import { afterEach, describe, expect, test, vi } from "vitest";
import { viewOf } from "../../shared/snapshot";
import type { Farm, Player } from "../../shared/state";
import { playerIn, testWorld } from "../../shared/testWorld";
import { WORKBENCH } from "../../shared/tuning";
import { createControls } from "./controls";
import { fakeWindow } from "./testWindow";

afterEach(() => vi.unstubAllGlobals());

function setUp() {
  const keys = fakeWindow();
  const send = vi.fn();
  const game = new AbortController();
  const canvas = new EventTarget() as HTMLCanvasElement;
  const roll = vi.fn();
  const controls = createControls({ canvas, send, groundAt: () => null, roll, signal: game.signal });
  return { keys, send, roll, game, controls };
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

describe("on the farm", () => {
  const armed = { weapons: { crossbow: 1, mortar: 0 }, walls: 1, crops: { carrot: 9, tomato: 0, pumpkin: 0 } } as const;
  function play(one: Partial<Player> = {}, farm: Partial<Farm> = armed) {
    const world = testWorld({ farm, one });
    const all = setUp();
    const self = playerIn(world, 0);
    const frame = () => all.controls.update(viewOf(world, 0), self, self, 1000);
    frame();
    all.send.mockClear();
    return { ...all, frame, self };
  }

  test("pressing 3 again moves on to the next weapon, and 4 takes out something to build", () => {
    const { keys, send } = play();

    for (const key of ["Digit3", "Digit3", "Digit4"]) keys.press(key);

    expect(send.mock.calls).toEqual([[{ type: "tool", tool: "shooter" }], [{ type: "tool", tool: "crossbow" }], [{ type: "tool", tool: "wall" }]]);
  });

  test("Space rolls the way the player faces, but not while they are down", () => {
    const { keys, roll, frame, self } = play();
    keys.press("Space");
    frame();
    frame();
    expect(roll).toHaveBeenCalledExactlyOnceWith(self.angle);

    const down = play({ hp: 0 });
    down.keys.press("Space");
    down.frame();
    expect(down.roll).not.toHaveBeenCalled();
  });

  test("F points at where the player stands when the mouse is nowhere, even while down", () => {
    const { keys, send, frame, self } = play({ hp: 0 });

    keys.press("KeyF");
    frame();
    frame();

    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "ping", x: self.x, z: self.z });
  });

  test("at the workbench E makes what is on offer, and Q looks at the next thing", () => {
    const { keys, send, frame } = play({ x: WORKBENCH.x, z: WORKBENCH.z + 1 }, { ...armed, crops: { carrot: 9, tomato: 9, pumpkin: 9 }, weapons: { crossbow: 0, mortar: 0 } });
    expect(frame()).toMatchObject({ craft: "crossbow", target: { kind: "craft" }, prompt: { text: "Make a Carrot Crossbow for 4 carrots" } });

    keys.press("KeyQ");
    expect(frame().craft).toBe("mortar");
    keys.press("KeyE");
    keys.release("KeyE");
    frame();

    expect(send).toHaveBeenCalledWith({ type: "craft", recipe: "mortar" });
    // Pressing once more must not spend crops on something nobody asked for.
    expect(frame().craft).toBe("mortar");
  });
});
