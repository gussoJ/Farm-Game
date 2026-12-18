import { expect, test } from "vitest";
import { moveAll, puddlesOf } from "../../../shared/movement";
import type { Patch, Player } from "../../../shared/state";
import { playerIn, testWorld } from "../../../shared/testWorld";
import { SPITTER } from "../../../shared/tuning";
import { createPrediction } from "./prediction";

const PUDDLE: Patch = { id: 1, kind: "spit", x: 0, z: 0, radius: SPITTER.globRadius, seconds: SPITTER.puddleSeconds, dries: 0 };
const WALKING: Partial<Player> = { x: -2, z: 0, input: { x: 1, z: 0 }, safe: 0 };

test("walking through a puddle is predicted as slowly as the server plays it, so nothing needs correcting", () => {
  const server = playerIn(moveAll(testWorld({ one: WALKING, two: { x: 6, z: 6 }, farm: { patches: [PUDDLE] } }), 1), 0);
  const dry = playerIn(moveAll(testWorld({ one: WALKING, two: { x: 6, z: 6 } }), 1), 0);
  const prediction = createPrediction(playerIn(testWorld({ one: WALKING }), 0), 0);
  prediction.wet(puddlesOf([PUDDLE]));

  const predicted = prediction.frame(1000, [], false).state;

  expect(server.x).toBeLessThan(dry.x - 0.3);
  expect(predicted.x).toBeCloseTo(server.x, 3);
});
