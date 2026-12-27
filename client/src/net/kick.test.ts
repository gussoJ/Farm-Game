import { describe, expect, test } from "vitest";
import { advance } from "../../../shared/movement";
import { newPlayer, type Player } from "../../../shared/state";
import { BLUNDERBUSS, CROSSBOW, HIT, MORTAR, TICK_HZ } from "../../../shared/tuning";
import { createPrediction } from "./prediction";

const TICK_MS = 1000 / TICK_HZ;
const FRAME_MS = 1000 / 60;
const START: Player = { ...newPlayer(0, "One"), x: 0, z: -2.5 };
/** The server fires 60 ms after us, and its word reaches us 40 ms after each of its ticks. */
const SERVER_FIRES_MS = 60;
const PING_MS = 40;

/** The server's own copy of us `ticks` after it fired a shot that kicks `meters`. */
const serverAfter = (ticks: number, meters: number): Player => advance({ ...START, knock: { x: -meters, z: 0 } }, ticks).state;

/** Where we are drawn, frame by frame, after our own shot kicked us `meters` back. */
function play(serverFires: boolean, meters: number): number[] {
  const prediction = createPrediction(START, 0);
  prediction.kick({ x: -meters, z: 0 }, 0);
  const xs: number[] = [];
  let told = -1;
  for (let now = 0; now < 1600; now += FRAME_MS) {
    const tick = Math.floor((now - SERVER_FIRES_MS - PING_MS) / TICK_MS);
    if (tick > told) {
      told = tick;
      const server = serverFires ? serverAfter(tick, meters) : START;
      prediction.reconcile({ ...server, moveTicks: 0 }, now, []);
    }
    xs.push(prediction.frame(now, []).drawn.x);
  }
  return xs;
}

describe.each([
  ["crossbow", CROSSBOW.kick],
  ["mortar", MORTAR.kick],
  ["blunderbuss", BLUNDERBUSS.kick],
] as const)("the %s's kick", (_weapon, meters) => {
  test("starts at once, and the server's push takes over without a jump or a second push", () => {
    const xs = play(true, meters);

    expect(xs[Math.round(200 / FRAME_MS)]).toBeLessThan(-meters * 0.6);
    const steps = xs.slice(1).map((x, index) => Math.abs(x - (xs[index] ?? x)));
    // The push itself is fastest in its first tick; a correction would add to that.
    const fastest = (meters * HIT.knockShare * FRAME_MS) / TICK_MS;
    expect(Math.max(...steps)).toBeLessThan(fastest * 1.08);
    expect(xs.at(-1)).toBeCloseTo(-meters, 2);
  });

  test("is kept for a second shot while the server's word still carries the push of the first", () => {
    const prediction = createPrediction(START, 0);
    const word = (ticks: number): Player => ({ ...serverAfter(ticks, BLUNDERBUSS.kick), moveTicks: 0 });
    prediction.kick({ x: -meters, z: 0 }, 0);
    prediction.reconcile(word(0), 150, []);
    const afterFirst = prediction.isKicked();

    prediction.kick({ x: -meters, z: 0 }, 160);
    prediction.reconcile(word(1), 200, []);
    const beforeSecond = prediction.isKicked();
    prediction.reconcile(word(0), 400, []);

    expect([afterFirst, beforeSecond, prediction.isKicked()]).toEqual([false, true, false]);
  });

  test("is taken back if the server never fired", () => {
    expect(play(false, meters).at(-1)).toBeCloseTo(START.x, 1);
  });
});
