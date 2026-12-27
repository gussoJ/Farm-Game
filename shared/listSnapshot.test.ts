// Thornbushes and finds left the header for lists of their own, sent like structures: docs/PHASE5.md section 4.
import { expect, test } from "vitest";
import { applyAction } from "./actions";
import { encode } from "./protocol";
import { stepWorld } from "./simulation";
import { applySnapshot, diff, viewOf } from "./snapshot";
import type { Find, Thorn, World } from "./state";
import { bareFarm, testWorld } from "./testWorld";
import { DEFENSES, TICK_HZ } from "./tuning";
import { isBuildableGround, SQUARE_COUNT, squareCenter } from "./world";

const TICK = 1 / TICK_HZ;
const open = Array.from({ length: SQUARE_COUNT }, (_, square) => square).filter((square) => isBuildableGround(square, false, 0));
const bushes: readonly Thorn[] = open.slice(0, 150).map((square, index) => ({ id: 1000 + index, square, grown: DEFENSES.thornbush.days, uses: DEFENSES.thornbush.uses }));
/** A tick that carries the clock over a whole second, so its header goes out. */
const overASecond = (world: World): World => ({ ...world, farm: { ...world.farm, secondsLeft: Math.floor(world.farm.secondsLeft) - 1 + TICK / 2 } });

test("a clock tick with 150 thornbushes on the farm carries no thorns, and is as small as with none", () => {
  const bare = overASecond(testWorld());
  const grown = { ...bare, farm: { ...bare.farm, thorns: bushes } };

  const snapshot = diff(grown, stepWorld(grown, TICK), 1);
  const without = diff(bare, stepWorld(bare, TICK), 1);

  expect(bushes).toHaveLength(150);
  expect(Object.keys(snapshot ?? {})).toEqual(["tick", "header"]);
  expect(Object.keys(snapshot?.header ?? {})).not.toEqual(expect.arrayContaining(["thorns", "finds"]));
  expect(encode({ type: "snapshot", tick: 1, ...snapshot }).length).toBe(encode({ type: "snapshot", tick: 1, ...without }).length);
});

test("sowing one thornbush carries that one, and the client has it among the rest", () => {
  const square = open[200] ?? 0;
  const at = squareCenter(square);
  const before = testWorld({ farm: { thorns: bushes, seeds: { ...bareFarm().seeds, thornbush: 1 } }, one: { x: at.x + 1, z: at.z } });

  const after = applyAction(before, 0, { type: "sowThorn", square });
  const snapshot = diff(before, after, 1);

  expect(snapshot?.thorns).toEqual([{ id: before.farm.nextId, square, grown: 0, uses: DEFENSES.thornbush.uses }]);
  expect(snapshot?.thornsGone).toBeUndefined();
  expect(applySnapshot(viewOf(before, 0), snapshot ?? { tick: 1 }).thorns).toEqual(after.farm.thorns);
});

test("a thornbush that changed or is used up is the only one sent", () => {
  const [first, second, ...rest] = bushes;
  if (!first || !second) throw new Error("no bushes");
  const before = testWorld({ farm: { thorns: bushes } });
  const after = { ...before, farm: { ...before.farm, thorns: [{ ...second, uses: 1 }, ...rest] } };

  const snapshot = diff(before, after, 1);

  expect(snapshot).toMatchObject({ thorns: [{ id: second.id, uses: 1 }], thornsGone: [first.id] });
  expect(applySnapshot(viewOf(before, 0), snapshot ?? { tick: 1 }).thorns).toEqual(after.farm.thorns);
});

test("a find taken is sent as gone, and the morning's new finds as themselves", () => {
  const finds: readonly Find[] = [{ id: 1, kind: "branch", crop: "carrot", x: 3, z: 3 }, { id: 2, kind: "crate", crop: "tomato", x: -3, z: 3 }];
  const before = testWorld({ farm: { finds } });
  const taken = { ...before, farm: { ...before.farm, finds: finds.slice(1) } };
  const dawn = { ...taken, farm: { ...taken.farm, finds: [{ id: 7, kind: "mushrooms", crop: "carrot", x: 0, z: 9 } as const] } };

  const first = diff(before, taken, 1);
  const second = diff(taken, dawn, 2);
  const view = applySnapshot(applySnapshot(viewOf(before, 0), first ?? { tick: 1 }), second ?? { tick: 2 });

  expect(first).toEqual({ tick: 1, findsGone: [1] });
  expect(second).toEqual({ tick: 2, finds: dawn.farm.finds, findsGone: [2] });
  expect(view.finds).toEqual(dawn.farm.finds);
});
