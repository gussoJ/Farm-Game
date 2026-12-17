import { describe, expect, test } from "vitest";
import { advance } from "../../../shared/movement";
import { newPlayer, type Player } from "../../../shared/state";
import { BLUNDERBUSS, TICK_HZ } from "../../../shared/tuning";
import { createPrediction } from "./prediction";

const TICK_MS = 1000 / TICK_HZ;
const FRAME_MS = 1000 / 60;
const START: Player = { ...newPlayer(0, "One"), x: 0, z: -2.5 };
const BACK = { x: -BLUNDERBUSS.kick, z: 0 };
/** The server fires 60 ms after us, and its word reaches us 40 ms after each of its ticks. */
const SERVER_FIRES_MS = 60;
const PING_MS = 40;

/** The server's own copy of us `ticks` after it fired. */
const serverAfter = (ticks: number): Player => advance({ ...START, knock: BACK }, ticks).state;

function play(serverFires: boolean): number[] {
  const prediction = createPrediction(START, 0);
  prediction.kick(BACK, 0);
  const xs: number[] = [];
  let told = -1;
  for (let now = 0; now < 1600; now += FRAME_MS) {
    const tick = Math.floor((now - SERVER_FIRES_MS - PING_MS) / TICK_MS);
    if (tick > told) {
      told = tick;
      const server = serverFires ? serverAfter(tick) : START;
      prediction.reconcile({ ...server, moveTicks: 0 }, now, [], false);
    }
    xs.push(prediction.frame(now, [], false).drawn.x);
  }
  return xs;
}

describe("the blunderbuss's kick", () => {
  test("starts at once, and the server's push takes over without a jump or a second push", () => {
    const xs = play(true);

    expect(xs[Math.round(200 / FRAME_MS)]).toBeLessThan(BACK.x * 0.6);
    const steps = xs.slice(1).map((x, index) => Math.abs(x - (xs[index] ?? x)));
    // The push itself moves 0.083 m a frame at its fastest; a correction would add to that.
    expect(Math.max(...steps)).toBeLessThan(0.09);
    expect(xs.at(-1)).toBeCloseTo(BACK.x, 2);
  });

  test("is taken back if the server never fired", () => {
    expect(play(false).at(-1)).toBeCloseTo(START.x, 1);
  });
});
