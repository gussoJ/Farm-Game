import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { stoveStage } from "./kitchen";
import type { DishId } from "./state";
import { playerIn, run, testWorld } from "./testWorld";
import { CHOP_SECONDS, COOK_SECONDS, DONE_SECONDS, KITCHEN, WARNING_SECONDS } from "./tuning";

/** Standing in front of something in the kitchen. */
const at = ({ x, z }: { x: number; z: number }) => ({ x, z: z + 0.9 });
const atBoard = at(KITCHEN.board);
const atStove = at(KITCHEN.stoves[0]);
const atCrate = at(KITCHEN.crate);
const stocked = { crops: { carrot: 4, tomato: 2, pumpkin: 1, mushroom: 0 } };
const hold = (dish: DishId | null = null) => ({ type: "interact", down: true, tile: null, dish }) as const;
const letGo = { type: "interact", down: false, tile: null, dish: null } as const;
const BURNS_AT = COOK_SECONDS + DONE_SECONDS + WARNING_SECONDS;

describe("chopping", () => {
  test("holding for three seconds uses the crops and puts the chopped dish in hand", () => {
    const chopping = applyAction(testWorld({ farm: stocked, one: atBoard }), 0, hold("pie"));

    const almost = run(chopping, CHOP_SECONDS - 0.2);
    expect(playerIn(almost, 0).carrying).toBeNull();
    expect(almost.farm.crops).toEqual(stocked.crops);

    const done = run(chopping, CHOP_SECONDS + 0.1);
    expect(playerIn(done, 0).carrying).toEqual({ dish: "pie", cooked: false, bonus: 0 });
    expect(done.farm.crops).toEqual({ carrot: 3, tomato: 2, pumpkin: 0, mushroom: 0 });
  });

  test("letting go or walking away early costs nothing", () => {
    const chopping = run(applyAction(testWorld({ farm: stocked, one: atBoard }), 0, hold("soup")), 2);

    const released = run(applyAction(chopping, 0, letGo), 3);
    expect(playerIn(released, 0)).toMatchObject({ carrying: null, chopping: null });

    const walked = run(applyAction(chopping, 0, { type: "move", x: 0, z: 1, seq: 1 }), 3);
    expect(playerIn(walked, 0)).toMatchObject({ carrying: null, chopping: null });
    expect(walked.farm.crops).toEqual(stocked.crops);
  });

  test.each([
    ["there are not enough crops", testWorld({ farm: { crops: { carrot: 1, tomato: 0, pumpkin: 0, mushroom: 0 } }, one: atBoard })],
    ["no dish is picked", testWorld({ farm: stocked, one: atBoard }), null],
    ["the board is too far away", testWorld({ farm: stocked })],
    ["their hands are full", testWorld({ farm: stocked, one: { ...atBoard, carrying: { dish: "soup", cooked: true } } })],
    ["the day is over", testWorld({ farm: { ...stocked, phase: "dusk" }, one: atBoard })],
  ])("does not start when %s", (_why, before, dish: DishId | null = "soup") => {
    expect(playerIn(applyAction(before, 0, hold(dish)), 0).chopping).toBeNull();
  });

  test("only one player can use the board at a time: whoever held first goes on chopping", () => {
    const first = applyAction(testWorld({ farm: stocked, one: atBoard, two: atBoard }), 0, hold("soup"));
    const second = applyAction(applyAction(first, 1, hold("soup")), 1, letGo);

    expect(playerIn(applyAction(first, 1, hold("soup")), 1).chopping).toBeNull();
    expect(playerIn(second, 0).chopping).not.toBeNull();
  });

  test("two dishes cannot be made from the same crops", () => {
    const start = testWorld({ farm: { crops: { carrot: 2, tomato: 0, pumpkin: 0, mushroom: 0 } }, one: atBoard });
    const used = applyAction(start, 0, hold("soup"));
    const eaten = { ...used, farm: { ...used.farm, crops: { carrot: 1, tomato: 0, pumpkin: 0, mushroom: 0 } } };

    const after = run(eaten, CHOP_SECONDS + 0.1);

    expect(playerIn(after, 0)).toMatchObject({ carrying: null, chopping: null });
    expect(after.farm.crops.carrot).toBe(1);
  });
});

describe("the stoves", () => {
  const chopped = { dish: "soup", cooked: false } as const;

  test("a chopped dish goes on an empty stove, and hands are free again", () => {
    const after = applyAction(testWorld({ one: { ...atStove, carrying: chopped } }), 0, hold());

    expect(after.farm.stoves).toEqual([{ dish: "soup", seconds: 0, bonus: 0 }, null, null]);
    expect(playerIn(after, 0).carrying).toBeNull();
  });

  test("a busy stove is skipped for the free one next to it, if that is in reach", () => {
    const between = { x: (KITCHEN.stoves[0].x + KITCHEN.stoves[1].x) / 2 - 0.2, z: KITCHEN.stoves[0].z + 0.9 };
    const busy = testWorld({ farm: { stoves: [{ dish: "pie", seconds: 1 }, null] }, one: { ...between, carrying: chopped } });

    expect(applyAction(busy, 0, hold()).farm.stoves[1]).toEqual({ dish: "soup", seconds: 0, bonus: 0 });
  });

  test("goes from cooking to done to warning at the right times", () => {
    expect(stoveStage(COOK_SECONDS - 0.1)).toBe("cooking");
    expect(stoveStage(COOK_SECONDS)).toBe("done");
    expect(stoveStage(COOK_SECONDS + DONE_SECONDS)).toBe("warning");
    expect(stoveStage(BURNS_AT)).toBe("burnt");
  });

  test("a dish cannot be taken early, can be taken once done, and only one player gets it", () => {
    const cooking = testWorld({ farm: { stoves: [{ dish: "soup", seconds: 0 }, null] }, one: atStove, two: atStove });
    expect(applyAction(run(cooking, COOK_SECONDS - 0.5), 0, hold()).farm.stoves[0]).not.toBeNull();

    const taken = applyAction(applyAction(run(cooking, COOK_SECONDS + 0.1), 0, hold()), 1, hold());
    expect(taken.farm.stoves[0]).toBeNull();
    expect(playerIn(taken, 0).carrying).toEqual({ dish: "soup", cooked: true, bonus: 0 });
    expect(playerIn(taken, 1).carrying).toBeNull();
  });

  test("a forgotten dish burns, is lost, and leaves the stove free", () => {
    const cooking = testWorld({ farm: { stoves: [{ dish: "soup", seconds: 0 }, null] } });

    const after = run(cooking, BURNS_AT + 0.1);

    expect(after.farm.stoves[0]).toBeNull();
    expect(after.farm.report.burnt).toBe(1);
    expect(after.events).toContainEqual({ type: "burnt", stove: 0 });
  });

  test("stoves stand still while a player is missing", () => {
    const full = testWorld({ farm: { stoves: [{ dish: "soup", seconds: 5 }, null] } });

    expect(run({ ...full, players: full.players.slice(0, 1) }, 30).farm.stoves[0]?.seconds).toBe(5);
  });
});

test("with full hands, tools do nothing, but helping a partner still works", () => {
  const busy = { carrying: { dish: "soup", cooked: true } } as const;
  const before = testWorld({ one: { x: -1, z: 1, ...busy }, two: { x: -1, z: 1, hp: 0 } });

  expect(applyAction(before, 0, { type: "use", tool: "seeds", tile: 1, crop: "carrot" })).toBe(before);
  expect(playerIn(applyAction(before, 0, { type: "shoot", down: true }), 0).firing).toBe(false);
  expect(playerIn(applyAction(before, 0, hold()), 0).reviving).toBe(true);
});

test("a finished dish goes into the crate, a raw one does not", () => {
  const raw = testWorld({ one: { ...atCrate, carrying: { dish: "soup", cooked: false } } });
  expect(applyAction(raw, 0, hold()).farm.crate.soup).toBe(0);

  const cooked = testWorld({ one: { ...atCrate, carrying: { dish: "soup", cooked: true } } });
  const after = applyAction(cooked, 0, hold());
  expect(after.farm.crate.soup).toBe(1);
  expect(playerIn(after, 0).carrying).toBeNull();
});
