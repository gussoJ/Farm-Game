import { expect, test } from "vitest";
import { moveAll } from "../../../shared/movement";
import type { Player } from "../../../shared/state";
import { playerIn, QUIET_NIGHT, testWorld } from "../../../shared/testWorld";
import { STAMINA } from "../../../shared/tuning";
import { createPrediction } from "./prediction";

const SPRINTING: Partial<Player> = { x: -2, z: -2.5, input: { x: 1, z: 0 }, sprinting: true, stamina: 60 };

test("by day a sprint is predicted as free, exactly as the server plays it", () => {
  const server = playerIn(moveAll(testWorld({ one: SPRINTING, two: { x: 6, z: 6 } }), 1), 0);
  const prediction = createPrediction(playerIn(testWorld({ one: SPRINTING }), 0), 0);
  prediction.calm(true);

  const predicted = prediction.frame(1000, []).state;

  expect(server.stamina).toBeGreaterThan(60);
  expect(predicted.stamina).toBe(server.stamina);
  expect(predicted.x).toBe(server.x);
});

test("at night a sprint is predicted to cost what the server takes", () => {
  const server = playerIn(moveAll(testWorld({ one: SPRINTING, two: { x: 6, z: 6 }, farm: QUIET_NIGHT }), 1), 0);
  const prediction = createPrediction(playerIn(testWorld({ one: SPRINTING }), 0), 0);
  prediction.calm(false);

  const predicted = prediction.frame(1000, []).state;

  expect(server.stamina).toBeCloseTo(60 - STAMINA.sprint);
  expect(predicted.stamina).toBe(server.stamina);
});
