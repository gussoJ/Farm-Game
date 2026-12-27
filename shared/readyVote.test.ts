import { expect, test } from "vitest";
import { applyAction } from "./actions";
import type { Phase, World } from "./state";
import { playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { DAY_SECONDS, DISHES, DUSK_SECONDS } from "./tuning";

const ready = { type: "ready", ready: true } as const;
const both = (world: World): World => applyAction(applyAction(world, 0, ready), 1, ready);
const EARLY = DAY_SECONDS - 20;

test("one player ready for night does not end the day", () => {
  const voted = run(applyAction(testWorld({ farm: { secondsLeft: EARLY } }), 0, ready), 1);

  expect(voted.farm.phase).toBe("day");
  expect(playerIn(voted, 0).ready).toBe(true);
  expect(playerIn(voted, 1).ready).toBe(false);
});

test("both ready ends the day at once, at any time of day: the van takes what is in the crate, pays, and dusk begins", () => {
  const order = { soup: 2, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
  const crate = { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 };
  const start = testWorld({ farm: { secondsLeft: EARLY, order, crate } });

  const dusk = run(both(start), 0.05);

  expect(dusk.farm).toMatchObject({ phase: "dusk", money: start.farm.money + DISHES.soup.price });
  expect(dusk.farm.secondsLeft).toBeCloseTo(DUSK_SECONDS, 0);
  expect(dusk.farm.report).toMatchObject({ orderMet: false, earned: DISHES.soup.price });
  expect(dusk.events).toContainEqual({ type: "vanLeft", orderMet: false, raised: false });
  expect(dusk.players.every((player) => !player.ready)).toBe(true);
});

test("a van that already came is not paid twice when the day is voted over", () => {
  const after = testWorld({ farm: { secondsLeft: 30, crate: { soup: 1, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 }, order: { soup: 2, sauce: 0, pie: 0, stew: 0, skillet: 0, feast: 0 } } });

  const dusk = run(both(after), 0.05);

  expect(dusk.farm).toMatchObject({ phase: "dusk", money: after.farm.money });
});

test("a vote can be taken back", () => {
  const voted = applyAction(testWorld({ farm: { secondsLeft: EARLY } }), 0, ready);

  const back = applyAction(applyAction(voted, 0, { type: "ready", ready: false }), 1, ready);

  expect(run(back, 1).farm.phase).toBe("day");
});

test("a player casts only their own vote, however often they send it", () => {
  const voted = run(applyAction(applyAction(testWorld({ farm: { secondsLeft: EARLY } }), 0, ready), 0, ready), 1);

  expect(playerIn(voted, 1).ready).toBe(false);
  expect(voted.farm.phase).toBe("day");
});

test("alone on the farm, nothing ends", () => {
  const voted = both(testWorld({ farm: { secondsLeft: EARLY } }));
  const alone = { ...voted, players: voted.players.filter(({ slot }) => slot === 0) };

  expect(run(alone, 1).farm.phase).toBe("day");
});

test("a night or a dusk cannot be voted over", () => {
  for (const farm of [QUIET_NIGHT, { phase: "dusk" as Phase, secondsLeft: DUSK_SECONDS }]) {
    const voted = both(testWorld({ farm: { ...farm, slugsToCome: 3 } }));

    expect(voted.players.every((player) => !player.ready)).toBe(true);
    const forced = { ...voted, players: voted.players.map((player) => ({ ...player, ready: true })) };
    expect(run(forced, 0.1).farm.phase).toBe(farm.phase);
  }
});
