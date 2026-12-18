import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ClientMessage } from "../../shared/protocol";
import { viewOf } from "../../shared/snapshot";
import type { Player } from "../../shared/state";
import { testWorld } from "../../shared/testWorld";
import { FARM_HALF_SIZE } from "../../shared/tuning";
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

beforeEach(fakeSockets);
afterEach(restoreSockets);

/** Stands in for the scene or the sound: whatever is not given does nothing. */
function quiet<T extends object>(given: Partial<T> = {}): T {
  return new Proxy(given, { get: (target, key, receiver): unknown => Reflect.get(target, key, receiver) ?? (() => null) }) as T;
}

/** A game that has joined a farm, with the test as its server, its keyboard and its screen. */
function play(one: Partial<Player> = {}) {
  const keys = fakeWindow();
  let draw: FrameRequestCallback = () => undefined;
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    draw = next;
    return 0;
  });
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("HTMLElement", Object);
  const render = vi.fn<GameScene["render"]>();
  const canvas = new EventTarget() as HTMLCanvasElement;
  const scene = quiet<GameScene>({ render });
  startGame({ code: "CARROT", identity: { token: "t", name: "Ann" }, create: false, scene, audio: quiet<GameAudio>(), canvas, withBot: false, onStatus: () => undefined });
  const view = viewOf(testWorld({ one }), 0);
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
  return { keys, canvas, join, frames, sent, drawn: () => render.mock.lastCall?.[0].focus };
}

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
