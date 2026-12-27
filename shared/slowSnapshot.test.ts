// The slow part of the snapshot: docs/PHASE5.md section 4.
import { expect, test } from "vitest";
import { applyAction } from "./actions";
import { NEW_BOOK } from "./book";
import { count } from "./counting";
import { harvestAt } from "./harvest";
import { stepWorld } from "./simulation";
import { applySnapshot, diff, viewOf } from "./snapshot";
import { EMPTY_TILE, type World } from "./state";
import { aSlug, bareFarm, QUIET_NIGHT, testWorld } from "./testWorld";
import { CROPS, DAY_SECONDS, DUSK_SECONDS, TICK_HZ } from "./tuning";

const TICK = 1 / TICK_HZ;
/** What the server does before it tells anyone: the book counts the tick. */
const counted = (before: World, after: World): World => ({ ...after, farm: { ...after.farm, book: count(after.farm.book, after.events, before.farm, after.farm) } });
/** A tick that carries the clock over a whole second, so its header goes out. */
const overASecond = (world: World): World => ({ ...world, farm: { ...world.farm, secondsLeft: Math.floor(world.farm.secondsLeft) - 1 + TICK / 2 } });

test("a tick in which only the clock moved carries no slow part", () => {
  const before = overASecond(testWorld());

  const snapshot = diff(before, counted(before, stepWorld(before, TICK)), 1);

  expect(Object.keys(snapshot ?? {})).toEqual(["tick", "header"]);
});

test("a tick with a kill carries no book, though the book counted it", () => {
  const armed = testWorld({ farm: { ...QUIET_NIGHT, slugs: [aSlug({ x: 2, hp: 1 }), aSlug({ id: 9, x: -9, z: 9 })] }, one: { x: 0, z: 0, angle: 0, tool: "shooter" } });
  let world = applyAction(armed, 0, { type: "shoot", down: true });
  let view = viewOf(armed, 0);
  for (let tick = 1; tick <= TICK_HZ && world.farm.book === NEW_BOOK; tick += 1) {
    const before = { ...world, events: [] };
    world = counted(before, stepWorld(before, TICK));
    const snapshot = diff(before, world, tick);
    expect(snapshot?.slow).toBeUndefined();
    if (snapshot) view = applySnapshot(view, snapshot);
  }

  expect(world.farm.book.beaten).toEqual({ slug: 1 });
  expect(view.slugs).toHaveLength(1);
  expect(view.book).toBe(NEW_BOOK);
});

test("a tick with a harvest carries no book either", () => {
  const ripe = { ...EMPTY_TILE, crop: "carrot", grown: CROPS.carrot.days } as const;
  const before = testWorld({ farm: { tiles: bareFarm().tiles.map((tile, index) => (index === 5 ? ripe : tile)) } });

  const after = counted(before, harvestAt(before, 0, 5));

  expect(after.farm.book.picked).toEqual({ carrot: { normal: 1 } });
  expect(diff(before, after, 1)).toMatchObject({ header: { crops: { carrot: before.farm.crops.carrot + 1 } } });
  expect(diff(before, after, 1)?.slow).toBeUndefined();
});

test("the book goes out whole at dusk and at dawn, and only the book", () => {
  const read = { ...NEW_BOOK, perfectDodges: 3 };
  const day = testWorld({ farm: { secondsLeft: TICK / 2, book: read } });
  const night = testWorld({ farm: { ...QUIET_NIGHT, secondsLeft: TICK / 2, book: read } });

  for (const before of [day, night]) {
    const after = counted(before, stepWorld(before, TICK));
    const snapshot = diff(before, after, 1);

    expect(after.farm.phase).not.toBe(before.farm.phase);
    expect(snapshot?.slow).toEqual({ book: after.farm.book });
    expect(applySnapshot(viewOf(testWorld(), 0), snapshot ?? { tick: 1 }).book).toBe(after.farm.book);
  }
});

test("the welcome view holds every slow part, and the header none of them", () => {
  const read = { ...NEW_BOOK, perfectDodges: 3 };
  const world = testWorld({ farm: { secondsLeft: DAY_SECONDS, book: read, money: 1 } });

  const header = diff(world, { ...world, farm: { ...world.farm, money: 2 } }, 1)?.header;

  expect(viewOf(world, 0).book).toBe(read);
  expect(header).toMatchObject({ money: 2 });
  expect(Object.keys(header ?? {})).not.toEqual(expect.arrayContaining(["book"]));
});

test("the day's end reaches the client whole: the finds go, and the book comes", () => {
  const before = testWorld({ farm: { secondsLeft: TICK / 2, finds: [{ id: 1, kind: "branch", crop: "carrot", x: 3, z: 3 }] } });

  const after = counted(before, stepWorld(before, TICK));
  const view = applySnapshot(viewOf(before, 0), diff(before, after, 1) ?? { tick: 1 });

  expect(after.farm).toMatchObject({ phase: "dusk", secondsLeft: DUSK_SECONDS });
  expect({ ...view, tick: 0 }).toEqual(viewOf(after, 0));
});
