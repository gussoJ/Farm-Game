import { expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { aBeetle, testWorld } from "../../../shared/testWorld";
import { cameFrom } from "./hurtEdge";

const hurt = { type: "hurt", slot: 0, by: 7, damage: 10, angle: 0, x: 2, z: 3 } as const;
const empty = viewOf(testWorld(), 0);

test("a blow comes from the side opposite to the way it travels, even when its pest has run past or is gone", () => {
  expect(cameFrom({ ...hurt, angle: 0 }, empty).x).toBeCloseTo(-1);
  expect(cameFrom({ ...hurt, angle: Math.PI / 2 }, empty).y).toBeCloseTo(-1);

  const charging = viewOf(testWorld({ farm: { beetles: [aBeetle({ id: 7, act: "charge", x: 5, z: 3 })] } }), 0);
  expect(cameFrom(hurt, charging).x).toBeCloseTo(-1);
});

test("a slam comes from where the beetle stands, whichever way it faces", () => {
  const slammed = viewOf(testWorld({ farm: { beetles: [aBeetle({ id: 7, act: "open", angle: 0, x: 5, z: 3 })] } }), 0);
  const side = cameFrom(hurt, slammed);

  expect(side.x).toBeCloseTo(1);
  expect(side.y).toBeCloseTo(0);
});
