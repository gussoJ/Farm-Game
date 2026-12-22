import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ClientMessage } from "../../shared/protocol";
import { viewOf } from "../../shared/snapshot";
import { type Farm, NO_CROPS, NO_OUTFIT, type Player } from "../../shared/state";
import { testWorld } from "../../shared/testWorld";
import { FARM_HALF_SIZE, QUIET_LIMIT_MS, RECONNECT_MIN_MS } from "../../shared/tuning";
import type { GameAudio } from "./audio/audio";
import { startGame } from "./game";
import type { GameScene } from "./scene/scene";
import { fakeSockets, restoreSockets, sockets } from "./testSocket";
import { fakeWindow } from "./testWindow";

// The HUD and the F3 panel need a page. The game only needs them to be there.
vi.mock("./ui/elements", () => ({ element: () => ({ cloneNode: () => ({}), replaceWith: () => undefined }) }));
vi.mock("./ui/hud", () => ({ createHud: () => ({ update: () => undefined, react: () => undefined }) }));
vi.mock("./ui/debugOverlay", () => ({ createDebugOverlay: () => ({ countFrame: () => undefined }) }));

const FRAME_MS = 16;
/** Against the east fence, where walking east moves nothing. */
const AT_FENCE = { x: FARM_HALF_SIZE, z: 0 } as const;
/** Open ground with room to run east. */
const IN_THE_OPEN = { x: 2.5, z: -5 } as const;

beforeEach(fakeSockets);
afterEach(restoreSockets);

/** Stands in for the scene or the sound: whatever is not given does nothing. */
function quiet<T extends object>(given: Partial<T> = {}): T {
  return new Proxy(given, { get: (target, key, receiver): unknown => Reflect.get(target, key, receiver) ?? (() => null) }) as T;
}

/** A game that has joined a farm, with the test as its server, its keyboard and its screen. */
function play(one: Partial<Player> = {}, farm: Partial<Farm> = {}) {
  const keys = fakeWindow();
  let draw: FrameRequestCallback = () => undefined;
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    draw = next;
    return 0;
  });
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("HTMLElement", Object);
  const render = vi.fn<GameScene["render"]>();
  const react = vi.fn<GameScene["react"]>();
  const canvas = new EventTarget() as HTMLCanvasElement;
  const scene = quiet<GameScene>({ render, react });
  startGame({ code: "CARROT", identity: { token: "t", name: "Ann" }, create: false, scene, audio: quiet<GameAudio>(), canvas, withBot: false, onStatus: () => undefined });
  const view = viewOf(testWorld({ one, farm }), 0);
  const join = () => {
    sockets.at(-1)?.accept();
    sockets.at(-1)?.hear({ type: "welcome", slot: 0, view });
  };
  const frames = (ms: number) => {
    for (let passed = 0; passed < ms; passed += FRAME_MS) {
      vi.advanceTimersByTime(FRAME_MS);
      draw(performance.now());
    }
  };
  /** Everything said to the server on the connection now open. */
  const sent = () => (sockets.at(-1)?.send.mock.calls ?? []).map(([raw]) => JSON.parse(String(raw)) as ClientMessage);
  join();
  frames(100);
  const press = () => canvas.dispatchEvent(Object.assign(new Event("pointerdown"), { button: 0, clientX: 0, clientY: 0 }));
  /** How many shots the player has been shown so far. */
  const shots = () => react.mock.calls.filter(([event]) => event.type === "shot").length;
  return { keys, press, join, frames, sent, shots, drawn: () => render.mock.lastCall?.[0].focus, frame: () => render.mock.lastCall?.[0] };
}

test("the scene is given the land the farm owns", () => {
  const { frame } = play();
  expect(frame()?.land).toEqual(viewOf(testWorld(), 0).land);
});

describe("what a player owns and wears", () => {
  const outfit = { ...NO_OUTFIT, blueprints: ["springStock" as const], fitted: { ...NO_OUTFIT.fitted, blunderbuss: "springStock" as const }, gear: ["light" as const], worn: { boots: "light" as const, belt: null } };
  const armed = { outfit, weapons: { crossbow: 0, mortar: 0, blunderbuss: 1 }, byproducts: { ...NO_CROPS, pumpkin: 5 } };

  test("the scene is given the boots, belt and weapon blueprints of the player", () => {
    const { frame } = play({}, armed);

    expect(frame()?.actors[0]).toMatchObject({ worn: outfit.worn, fits: outfit.fitted });
  });

  test("a spring stock's throw is drawn at once as a throw, not a tumble", () => {
    const { press, frames, frame } = play({ ...IN_THE_OPEN, tool: "blunderbuss" }, armed);

    press();
    frames(2 * FRAME_MS);

    expect(frame()?.actors[0]).toMatchObject({ thrown: true, rolling: false });
  });
});

test("a key pressed long after one that moved nothing starts the walk from where the player stands", () => {
  const { keys, frames, drawn } = play(AT_FENCE);
  keys.press("KeyD");
  frames(100);
  keys.release("KeyD");
  frames(2000);

  keys.press("KeyA");
  frames(FRAME_MS);

  expect(drawn()?.x).toBeGreaterThan(AT_FENCE.x - 0.5);
});

test("keys still held when a dropped connection comes back are sent to the server it joins again", () => {
  const { keys, frames, join, sent } = play();
  keys.press("KeyW");
  keys.press("ShiftLeft");
  frames(100);

  sockets.at(-1)?.drop(1006);
  vi.advanceTimersByTime(RECONNECT_MIN_MS);
  join();

  expect(sent()).toContainEqual(expect.objectContaining({ type: "move", x: 0, z: -1, sprint: true }));
});

test("a key let go while the server could not be reached is let go on the server once it is heard again", () => {
  const { keys, frames, sent } = play();
  keys.press("KeyW");
  frames(QUIET_LIMIT_MS.running + 600);
  keys.release("KeyW");
  frames(100);

  sockets.at(-1)?.hear({ type: "pong", t: 0 });

  expect(sent().at(-1)).toMatchObject({ type: "move", x: 0, z: 0 });
});

test("pulling the trigger in the middle of a sprint does not take back ground already covered", () => {
  const { keys, press, frames, drawn } = play({ ...IN_THE_OPEN, tool: "shooter" });
  keys.press("ShiftLeft");
  keys.press("KeyD");
  frames(500);
  const before = drawn()?.x ?? Infinity;

  press();
  frames(2 * FRAME_MS);

  expect(drawn()?.x).toBeGreaterThan(before);
});

test("a trigger held while the server cannot be reached shows no shots, since none of them can be fired", () => {
  const { press, frames, shots } = play({ tool: "shooter" });
  press();
  frames(100);
  const shown = shots();
  expect(shown).toBeGreaterThan(0);

  sockets.at(-1)?.drop(1006);
  frames(1000);

  expect(shots()).toBe(shown);
});
