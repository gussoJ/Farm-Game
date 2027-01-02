import { describe, expect, test } from "vitest";
import { applyAction, interactionFor } from "./actions";
import { isAloft, landingSpot } from "./mushrooms";
import { parseClientMessage } from "./protocol";
import { diff, viewOf } from "./snapshot";
import { stepWorld } from "./simulation";
import { distance, type Farm, type Find, type Player, seatFarm, type World } from "./state";
import { aStructure, bareFarm, playerIn, QUIET_NIGHT, run, testWorld, treeIn, treeWith } from "./testWorld";
import { FINDS, MUSHROOMS, NOTICE_BOARD, PLAYER_MAX_HP, SLUG, TICK_HZ } from "./tuning";
import { squareAt } from "./world";

/** Open grass, with four free meters to the east and nothing in reach. */
const OPEN = { x: 0, z: 10.4 };
const AWAY = { x: -10, z: 10.4 };
const EAT = { type: "interact", down: true, tile: null, dish: null } as const;
const MUSHROOM: Find = { id: 9, kind: "mushrooms", crop: "carrot", ...OPEN };
/** The same one, thrown here a while ago. */
const LANDED: Find = { ...MUSHROOM, lands: 5000 };
const TICK = 1 / TICK_HZ;

/** A night on which nothing comes, with both players far enough apart. */
const night = (farm: Partial<Farm> = {}, one: Partial<Player> = {}, two: Partial<Player> = {}): World =>
  testWorld({ farm: { ...QUIET_NIGHT, slugsToCome: 1, ...farm }, one: { ...OPEN, ...one }, two: { ...AWAY, ...two } });
const pockets = ({ farm }: World) => [farm.pocket, farm.second.pocket];
const withPocket = (one: number, two = 0): Partial<Farm> => ({ pocket: one, second: { ...bareFarm().second, pocket: two } });
const thrown = (world: World, wanted = 9) => applyAction(world, 0, { type: "toss", angle: 0, distance: wanted });
const lastEvent = ({ events }: World) => events.at(-1);

describe("a mushroom found in the morning", () => {
  const found = (one: Partial<Player>, farm: Partial<Farm> = {}) => testWorld({ farm: { finds: [MUSHROOM], ...farm }, one: { ...OPEN, ...one }, two: AWAY });

  test("is eaten on the spot by someone who is hurt, as before", () => {
    const after = applyAction(found({ hp: 50 }), 0, EAT);

    expect(playerIn(after, 0).hp).toBe(50 + FINDS.heal);
    expect(after.farm).toMatchObject({ finds: [], pocket: 0 });
    expect(lastEvent(after)).toMatchObject({ type: "found", kind: "mushrooms" });
  });

  test("is taken along by someone in full health, for whom eating it would be a waste", () => {
    const after = applyAction(found({}), 0, EAT);

    expect(after.farm).toMatchObject({ finds: [], pocket: 1 });
    expect(lastEvent(after)).toEqual({ type: "pocketed", slot: 0, ...OPEN });
  });

  test("goes into the pocket of whoever picked it", () => {
    const start = testWorld({ farm: { finds: [MUSHROOM] }, one: AWAY, two: OPEN });

    expect(pockets(applyAction(start, 1, EAT))).toEqual([0, 1]);
  });

  test("stays for the partner when the pocket is full and nothing hurts", () => {
    const full = found({}, withPocket(MUSHROOMS.most));

    expect(interactionFor(full, playerIn(full, 0), null, null)).toBeNull();
    expect(applyAction(full, 0, EAT)).toBe(full);
  });
});

describe("throwing one", () => {
  test("puts it four meters toward the aim, out of the pocket, and says from where to where", () => {
    const after = thrown(night(withPocket(2)));

    const to = { x: OPEN.x + MUSHROOMS.meters, z: OPEN.z };
    expect(after.farm.pocket).toBe(1);
    expect(after.farm.finds).toMatchObject([{ kind: "mushrooms", ...to }]);
    expect(lastEvent(after)).toEqual({ type: "tossed", slot: 0, ...OPEN, to });
  });

  test("comes down where the player points when that is nearer, so a partner close by gets it too, but never at one's own feet", () => {
    const at = (wanted: number) => (thrown(night(withPocket(1)), wanted).farm.finds[0]?.x ?? 0) - OPEN.x;

    expect(at(2.5)).toBeCloseTo(2.5);
    expect(at(0)).toBeCloseTo(MUSHROOMS.least);
    expect(MUSHROOMS.least).toBeGreaterThan(MUSHROOMS.reach);
  });

  test("needs one, someone standing, free hands and a partner", () => {
    const refused = [
      night(),
      night(withPocket(1), { hp: 0 }),
      night(withPocket(1), { carrying: { dish: "soup", cooked: true, bonus: 0 } }),
      { ...night(withPocket(1)), players: night().players.slice(0, 1) },
    ];
    for (const world of refused) expect(thrown(world)).toBe(world);
  });

  test("goes over a wall that still leaves room behind it, and lands before what it cannot pass", () => {
    const square = squareAt({ x: OPEN.x + 2, z: OPEN.z }) ?? 0;
    const wall = night({ ...withPocket(1), structures: [aStructure({ square })] });
    const end = night({ ...withPocket(1), structures: [aStructure({ square: squareAt({ x: OPEN.x + MUSHROOMS.meters, z: OPEN.z }) ?? 0 })] });

    expect(landingSpot(wall.farm, playerIn(wall, 0), 0).x).toBeCloseTo(OPEN.x + MUSHROOMS.meters);
    const spot = landingSpot(end.farm, playerIn(end, 0), 0);
    expect(spot.x).toBeLessThan(OPEN.x + MUSHROOMS.meters - 0.5);
    expect(spot.x).toBeGreaterThan(OPEN.x + 1);
  });

  test("never leaves the farm or lands in something solid, whichever way it goes", () => {
    for (let turn = 0; turn < 16; turn += 1) {
      const angle = (turn / 16) * Math.PI * 2 - Math.PI;
      for (const from of [OPEN, { x: 11.5, z: 0 }, { x: NOTICE_BOARD.x, z: NOTICE_BOARD.z + 1.2 }]) {
        const { farm } = night(withPocket(1));
        const spot = landingSpot(farm, from, angle);
        const there = testWorld({ farm: { ...farm, finds: [{ ...LANDED, ...spot }] }, one: spot, two: AWAY });

        expect(distance(from, spot)).toBeLessThanOrEqual(MUSHROOMS.meters + 1e-9);
        expect(run(there, 0.1).farm.pocket).toBe(farm.pocket + 1);
      }
    }
  });
});

describe("one lying there", () => {
  const lying = (one: Partial<Player>, two: Partial<Player> = {}, farm: Partial<Farm> = {}) => night({ finds: [LANDED], ...farm }, one, two);

  test("is picked up by the partner who walks over it, and eaten with E when it is needed", () => {
    const start = thrown(night(withPocket(1), {}, { x: OPEN.x + MUSHROOMS.meters, z: OPEN.z, hp: 40 }));
    const caught = run(start, MUSHROOMS.seconds + 0.1);
    const eaten = applyAction(caught, 1, EAT);

    expect(pockets(caught)).toEqual([0, 1]);
    expect(caught.farm.finds).toEqual([]);
    expect(caught.events).toContainEqual({ type: "pocketed", slot: 1, x: OPEN.x + MUSHROOMS.meters, z: OPEN.z });
    expect(playerIn(eaten, 1).hp).toBe(40 + FINDS.heal);
    expect(pockets(eaten)).toEqual([0, 0]);
    expect(lastEvent(eaten)).toMatchObject({ type: "found", slot: 1, kind: "mushrooms" });
  });

  test("is in the air for a moment first, and nobody has it then", () => {
    const start = thrown(night(withPocket(1), {}, { x: OPEN.x + MUSHROOMS.meters, z: OPEN.z }));
    const [find] = start.farm.finds;

    expect(find && isAloft(find, start.farm.secondsLeft)).toBe(true);
    expect(pockets(run(start, MUSHROOMS.seconds - 2 * TICK))).toEqual([0, 0]);
  });

  test("comes back to the thrower who walks over it, but not for 2 s, when only the partner has it", () => {
    const start = thrown(night(withPocket(1)));
    const over = (slot: 0 | 1): World => ({ ...start, players: start.players.map((each) => (each.slot === slot ? { ...each, x: OPEN.x + MUSHROOMS.meters, z: OPEN.z } : each)) });

    expect(MUSHROOMS.notBackFor).toBe(2);
    expect(pockets(run(over(0), MUSHROOMS.notBackFor - 2 * TICK))).toEqual([0, 0]);
    expect(pockets(run(over(0), MUSHROOMS.notBackFor + 2 * TICK))).toEqual([1, 0]);
    expect(pockets(run(over(1), MUSHROOMS.seconds + 2 * TICK))).toEqual([0, 1]);
  });

  test("thrown before the thrower's clock started anew for the night, comes back at once", () => {
    expect(pockets(stepWorld(lying({}, {}, { finds: [{ ...LANDED, by: 0 }] }), TICK))).toEqual([1, 0]);
  });

  test("goes to the nearer of two, and never into a full pocket or to someone who is down", () => {
    const near = { x: OPEN.x + 0.2, z: OPEN.z };
    const far = { x: OPEN.x - 0.7, z: OPEN.z };

    expect(pockets(stepWorld(lying(far, near), TICK))).toEqual([0, 1]);
    expect(pockets(stepWorld(lying(far, near, withPocket(0, MUSHROOMS.most)), TICK))).toEqual([1, MUSHROOMS.most]);
    expect(pockets(stepWorld(lying(far, { ...near, hp: 0 }), TICK))).toEqual([1, 0]);
    expect(stepWorld(lying(far, AWAY, withPocket(MUSHROOMS.most)), TICK).farm.finds).toHaveLength(1);
  });

  test("a morning's mushroom is not picked up by walking, only with E", () => {
    const day = testWorld({ farm: { finds: [MUSHROOM] }, one: OPEN, two: AWAY });

    expect(stepWorld(day, TICK).farm).toMatchObject({ pocket: 0, finds: [MUSHROOM] });
  });
});

describe("eating one that is carried", () => {
  test("is offered once the whole of it heals, so a press at a wall or a ripe crop never wastes one on a scratch", () => {
    const at = (hp: number) => {
      const world = night(withPocket(1), { hp });
      return interactionFor(world, playerIn(world, 0), null, null)?.kind;
    };

    expect(at(PLAYER_MAX_HP - FINDS.heal)).toBe("eat");
    expect(at(PLAYER_MAX_HP - FINDS.heal + 1)).toBeUndefined();
  });

  test("helps, but does not save a fresh player from a second lunge, or a pair that carries one each hardly ever goes down", () => {
    expect(PLAYER_MAX_HP + FINDS.heal).toBeLessThanOrEqual(2 * SLUG.lungeDamage);
  });

  test("goes by what the player's own body can have", () => {
    const tough = treeIn(0, treeWith({ strength: 28 }));
    const { farm } = night({ ...withPocket(1), ...tough });
    const world = night({ ...withPocket(1), ...tough }, { hp: PLAYER_MAX_HP - FINDS.heal + 5 });

    expect(farm.skills[0]).not.toEqual(farm.skills[1]);
    expect(interactionFor(world, playerIn(world, 0), null, null)?.kind).toBe("eat");
  });

  test("a partner who is down comes first", () => {
    const world = night(withPocket(1), { hp: 30 }, { ...OPEN, x: OPEN.x + 1, hp: 0 });

    expect(interactionFor(world, playerIn(world, 0), null, null)?.kind).toBe("revive");
  });
});

test("what was thrown outlasts dusk, for the night, but not dawn, so a pair cannot pile them up; what is carried outlasts both", () => {
  const mine = LANDED;
  const day = testWorld({ farm: { ...withPocket(1, 2), secondsLeft: TICK / 2, finds: [mine, { ...MUSHROOM, id: 10, kind: "branch", x: 5 }] }, one: AWAY, two: AWAY });

  const dusk = stepWorld(day, TICK);
  const morning = stepWorld({ ...dusk, farm: { ...dusk.farm, ...QUIET_NIGHT, secondsLeft: TICK / 2 } }, TICK);

  expect(dusk.farm.phase).toBe("dusk");
  expect(dusk.farm.finds).toEqual([mine]);
  expect(pockets(dusk)).toEqual([1, 2]);
  expect(morning.farm.phase).toBe("morning");
  expect(morning.farm.finds.some(({ lands }) => lands !== undefined)).toBe(false);
  expect(morning.farm.finds.length).toBeGreaterThanOrEqual(FINDS.least);
  expect(pockets(morning)).toEqual([1, 2]);
});

test("both seats are told what each carries, each from their own side", () => {
  const start = night(withPocket(1));
  const after = { ...start, farm: seatFarm({ ...seatFarm(start.farm, 1), pocket: 2 }, 1) };

  expect(viewOf(after, 1)).toMatchObject({ pocket: 1, second: { pocket: 2 } });
  expect(diff(start, after, 2)?.header).toMatchObject({ second: { pocket: 2 } });
  expect(diff(start, thrown(start), 2)?.header).toMatchObject({ pocket: 0 });
});

test("the message is a throw along an angle, and nothing else in it gets through", () => {
  expect(parseClientMessage(JSON.stringify({ type: "toss", angle: 1.5, distance: 3, extra: 1 }))).toEqual({ type: "toss", angle: 1.5, distance: 3 });
  for (const angle of [undefined, null, "1", 4, 1e999]) expect(parseClientMessage(JSON.stringify({ type: "toss", angle, distance: 3 }))).toBeNull();
  for (const wanted of [undefined, null, "1", -1, 1e999]) expect(parseClientMessage(JSON.stringify({ type: "toss", angle: 0, distance: wanted }))).toBeNull();
});
