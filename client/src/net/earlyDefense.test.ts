import { expect, test } from "vitest";
import type { Action } from "../../../shared/actions";
import { squareAt } from "../../../shared/field";
import { viewOf } from "../../../shared/snapshot";
import type { Farm, GameEvent, Phase } from "../../../shared/state";
import { aStructure, playerIn, testWorld } from "../../../shared/testWorld";
import { WORKBENCH } from "../../../shared/tuning";
import { createEarly } from "./early";

const bench = { x: WORKBENCH.x, z: WORKBENCH.z + 1 };
const free = squareAt({ x: bench.x, z: bench.z + 2 }) ?? 0;
const taken = squareAt({ x: bench.x + 1.4, z: bench.z + 2 }) ?? 0;
const rich: Partial<Farm> = {
  money: 1000,
  crops: { carrot: 9, tomato: 9, pumpkin: 9, mushroom: 0 },
  walls: 1,
  structures: [aStructure({ square: taken })],
};

test.each<[Action, GameEvent["type"], Phase?]>([
  [{ type: "roll", x: 1, z: 0, seq: 1 }, "rolled"],
  [{ type: "ping", x: 3, z: 9 }, "pinged"],
  [{ type: "craft", recipe: "crossbow" }, "crafted"],
  [{ type: "place", item: "wall", square: free }, "placed"],
  [{ type: "pickUp", square: taken }, "pickedUp"],
  [{ type: "buyTech", tech: "turret" }, "boughtTech", "morning"],
])("%o is shown at once, and only once", (action, type, phase = "dusk") => {
  const world = testWorld({ farm: { ...rich, phase }, one: bench });
  const view = viewOf(world, 0);
  const self = playerIn(world, 0);
  const early = createEarly();

  const event = early.foresee(view, self, action, 0);

  expect(event).toMatchObject({ type, slot: 0 });
  expect(event && early.confirm(event, 50)).toBe(true);
  expect(event && early.confirm(event, 60)).toBe(false);
});
