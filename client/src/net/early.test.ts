import { describe, expect, test } from "vitest";
import { type Action, applyAction } from "../../../shared/actions";
import { tileCenter } from "../../../shared/field";
import { viewOf } from "../../../shared/snapshot";
import { EMPTY_TILE, type Farm, type GameEvent, NO_CROPS, NO_OUTFIT, NO_SEEDS, type Player, seatFarm } from "../../../shared/state";
import { aSlug, playerIn, QUIET_NIGHT, testWorld, treeIn, treeWith } from "../../../shared/testWorld";
import { COOK_SECONDS, KITCHEN } from "../../../shared/tuning";
import { createEarly } from "./early";

const RIPE = { ...EMPTY_TILE, crop: "carrot", grown: 9 } as const;
const plant = (tile: number): Action => ({ type: "use", tool: "seeds", tile, crop: "carrot" });
const harvest = (tile: number): Action => ({ type: "interact", down: true, tile, dish: null });

/** A player standing next to the first tiles, with the server's view of the farm. */
function start(farm: Partial<Farm> = {}, one: Partial<Player> = {}) {
  const world = testWorld({ farm, one: { ...tileCenter(0), tool: "shooter", ...one } });
  return { view: viewOf(world, 0), self: playerIn(world, 0), early: createEarly() };
}
const tilesWith = (index: number, tile: Farm["tiles"][number]) =>
  testWorld().farm.tiles.map((each, at) => (at === index ? tile : each));

describe("a player's own action", () => {
  test("is shown at once, with everything it changes", () => {
    const { view, self, early } = start({ seeds: { ...NO_SEEDS, carrot: 5 } });

    const event = early.foresee(view, self, plant(0), 0);
    const shown = early.apply(view, self, 10);

    expect(event).toEqual({ type: "planted", slot: 0, tile: 0 });
    expect(shown.tiles[0]?.crop).toBe("carrot");
    expect(shown.seeds.carrot).toBe(4);
  });

  describe("that goes on while the key is held", () => {
    const board = { ...KITCHEN.board, tool: "shooter" } as const;
    const chop = { type: "interact", down: true, tile: null, dish: "soup" } as const;
    const crops = { ...NO_SEEDS, carrot: 9 };

    test("starts at once, and stops at once when the key is let go", () => {
      const { view, self, early } = start({ crops }, board);

      expect(early.foresee(view, self, chop, 0)).toBeNull();
      expect(playerIn({ ...testWorld(), players: early.apply(view, self, 10).players }, 0).chopping).toMatchObject({ dish: "soup" });

      early.foresee(view, self, { ...chop, down: false }, 50);
      expect(early.apply(view, self, 60).players[0]?.chopping).toBeNull();
    });

    test("is dropped if the server never starts it", () => {
      const { view, self, early } = start({ crops }, board);
      early.foresee(view, self, chop, 0);

      expect(early.apply(view, self, 9000).players[0]?.chopping).toBeNull();
    });

    test("is dropped within a second if the server refuses it, as when the partner took the board first", () => {
      const { view, self, early } = start({ crops }, board);
      early.foresee(view, self, chop, 0);

      expect(early.apply(view, self, 900).players[0]?.chopping).not.toBeNull();
      expect(early.apply(view, self, 1100).players[0]?.chopping).toBeNull();
    });

    test("leaves the rest to the server once it has started", () => {
      const { view, self, early } = start({ crops }, board);
      early.foresee(view, self, chop, 0);
      const busy = { ...self, chopping: { dish: "soup", seconds: 1 } } as const;

      expect(early.apply({ ...view, players: [busy] }, busy, 100).players[0]?.chopping?.seconds).toBe(1);
      // It ends on the server, and must not flare up again here.
      expect(early.apply(view, self, 200).players[0]?.chopping).toBeNull();
    });
  });

  test("is not shown a second time when the server confirms it", () => {
    const { view, self, early } = start();
    const event = early.foresee(view, self, plant(0), 0);
    if (!event) throw new Error("nothing was foreseen");

    expect(early.confirm(event, 60)).toBe(true);
    expect(early.confirm(event, 70)).toBe(false);
    expect(early.apply(view, self, 80)).toBe(view);
  });

  test("is still recognized when the server answers two seconds late", () => {
    const { view, self, early } = start();
    const event = early.foresee(view, self, plant(0), 0);
    if (!event) throw new Error("nothing was foreseen");

    expect(early.apply(view, self, 1900).tiles[0]?.crop).toBe("carrot");
    expect(early.confirm(event, 2000)).toBe(true);
  });

  test("is not mixed up with the same thing done by the partner or on another tile", () => {
    const { view, self, early } = start();
    early.foresee(view, self, plant(0), 0);

    expect(early.confirm({ type: "planted", slot: 1, tile: 0 }, 50)).toBe(false);
    expect(early.confirm({ type: "planted", slot: 0, tile: 1 }, 50)).toBe(false);
  });

  test("is taken back when the server never answers", () => {
    const { view, self, early } = start();
    early.foresee(view, self, plant(0), 0);

    expect(early.apply(view, self, 5000)).toBe(view);
  });

  test("stays shown while walking out of reach", () => {
    const { view, self, early } = start();
    early.foresee(view, self, plant(0), 0);
    const far = { ...self, x: 11 };
    const later = { ...view, players: view.players.map((each) => (each.slot === 0 ? far : each)) };

    const shown = early.apply(later, far, 60);

    expect(shown.tiles[0]?.crop).toBe("carrot");
    expect(shown.players.find(({ slot }) => slot === 0)?.x).toBe(11);
  });

  test("is foreseen from where the player stands now, not from where the last one was", () => {
    const { view, self, early } = start();
    early.foresee(view, self, plant(0), 0);
    const moved = { ...self, ...tileCenter(19) };
    const later = { ...view, players: view.players.map((each) => (each.slot === 0 ? moved : each)) };

    expect(early.foresee(later, moved, plant(19), 900)).toEqual({ type: "planted", slot: 0, tile: 19 });
    expect(early.foresee(later, moved, plant(1), 950)).toBeNull();
  });

  test("is taken back sooner on a quick connection, so a refusal does not linger", () => {
    const { view, self } = start();
    const early = createEarly(() => 60);
    early.foresee(view, self, plant(0), 0);

    expect(early.apply(view, self, 900).tiles[0]?.crop).toBe("carrot");
    expect(early.apply(view, self, 1100)).toBe(view);
  });

  test("gives way when the partner took the same crop first", () => {
    const { view, self, early } = start({ tiles: tilesWith(0, RIPE) });
    early.foresee(view, self, harvest(0), 0);
    const taken = { ...view, tiles: tilesWith(0, EMPTY_TILE) };

    expect(early.apply(taken, self, 60).crops).toEqual(view.crops);
  });
});

test("a row that comes up together is shown whole at once, and none of it again when the server says so", () => {
  const row = testWorld().farm.tiles.map((each, at) => (at < 3 ? RIPE : each));
  const { view, self, early } = start({ tiles: row });

  const shown = early.foreseeAll(view, self, harvest(0), 0);

  expect(shown.map((event) => event.type === "harvested" && event.tile)).toEqual([0, 1, 2]);
  expect(shown.map((event) => early.confirm(event, 50))).toEqual([true, true, true]);
  expect(early.confirm(shown[0] ?? { type: "empty", slot: 0 }, 60)).toBe(false);
});

test("taking a dish is confirmed only by the stove it was taken from", () => {
  const world = testWorld({
    farm: { stoves: [{ dish: "soup", seconds: COOK_SECONDS + 1 }, { dish: "soup", seconds: COOK_SECONDS + 1 }] },
    one: { x: KITCHEN.stoves[0].x, z: KITCHEN.stoves[0].z + 0.9 },
  });
  const early = createEarly();
  early.foresee(viewOf(world, 0), playerIn(world, 0), { type: "interact", down: true, tile: null, dish: null }, 0);

  expect(early.confirm({ type: "taken", slot: 0, stove: 1, dish: "soup" }, 50)).toBe(false);
  expect(early.confirm({ type: "taken", slot: 0, stove: 0, dish: "soup" }, 50)).toBe(true);
});

test("a hit on another pest is news while a Brawler's kick waits for its answer, and what the kick did is not", () => {
  const slugs = [aSlug({ id: 1, x: 1, z: 0, staggered: 1 }), aSlug({ id: 2, x: 3, z: 0 })];
  const { view, self, early } = start({ ...QUIET_NIGHT, slugs, ...treeIn(0, treeWith({ agility: 8, strength: 8 })) }, { x: 0, z: 0 });
  const caused = early.foreseeAll(view, self, { type: "interact", down: true, tile: null, dish: null }, 0);
  const landed = caused.find((event) => event.type === "hit" && event.id === 2);
  if (!landed) throw new Error("the kick landed on nothing");

  expect(early.confirm({ ...landed, id: 3 } as GameEvent, 10)).toBe(false);
  for (const event of caused) expect(early.confirm(event, 20)).toBe(true);
  expect(early.confirm(landed, 30)).toBe(false);
});

test("the last seed cannot be planted twice while waiting for the server", () => {
  const { view, self, early } = start({ seeds: { ...NO_SEEDS, carrot: 1 } });

  early.foresee(view, self, plant(0), 0);

  expect(early.foresee(view, self, plant(1), 20)).toBeNull();
});

test("actions that change nothing worth showing are not guessed at", () => {
  const { view, self, early } = start();

  expect(early.foresee(view, self, { type: "aim", angle: 1, distance: 5 }, 0)).toBeNull();
  expect(early.foresee(view, self, harvest(0), 0)).toBeNull();
});

describe("shooting", () => {
  const pull: Action = { type: "shoot", down: true };
  const seed = { type: "shot", slot: 0, weapon: "shooter", x: 0, z: 0, angle: 0, distance: 9 } as const;

  test("pulling the trigger shows no shot by itself: the trigger's own rhythm does", () => {
    const { view, self, early } = start();

    expect(early.foresee(view, self, pull, 0)).toBeNull();
  });

  test("each shot the trigger showed takes one shot from the server as its own, in turn", () => {
    const { early } = start();
    early.fired(seed, 0);
    early.fired(seed, 300);

    expect(early.confirm(seed, 80)).toBe(true);
    expect(early.confirm(seed, 380)).toBe(true);
    expect(early.confirm(seed, 680)).toBe(false);
  });

  test("a swing the trigger showed takes the server's own as its answer, and undoes nothing else waiting for one", () => {
    const { early, view, self } = start({ slugs: [], weapons: { crossbow: 0, mortar: 0, blunderbuss: 0, wobbler: 1 } }, { tool: "wobbler" });
    const swung = { type: "swung", slot: 0, x: 0, z: 0, angle: 0 } as const;
    early.fired(swung, 0);

    expect(early.apply(view, self, 10).players.find(({ slot }) => slot === 0)?.firing).toBe(true);
    expect(early.confirm(seed, 40)).toBe(false);
    expect(early.confirm({ ...swung, slot: 1 }, 40)).toBe(false);
    expect(early.confirm({ ...swung, x: 0.1, angle: 0.2 }, 80)).toBe(true);
    expect(early.confirm(swung, 530)).toBe(false);
  });

  test("an empty weapon still says so at once", () => {
    const out = start({ byproducts: NO_CROPS, weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 } }, { tool: "crossbow" });

    expect(out.early.foresee(out.view, out.self, pull, 0)?.type).toBe("empty");
  });
});

describe("as the second seat", () => {
  const kit = (carrot: number) => ({ weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 }, byproducts: { ...NO_CROPS, carrot }, bigCan: 0, outfit: NO_OUTFIT });
  /** The second player's view as its client holds it: their own kit where the first seat's is. The partner's crossbow is dry. */
  function second(farm: Partial<Farm> = {}) {
    const world = testWorld({ farm: { ...kit(0), second: kit(5), ...farm }, two: { ...tileCenter(0), tool: "crossbow" } });
    return { view: seatFarm(viewOf(world, 0), 1), self: playerIn(world, 1), early: createEarly() };
  }

  test("a loaded crossbow is not called empty because the partner's is", () => {
    const { view, self, early } = second();

    expect(early.foresee(view, self, { type: "shoot", down: true }, 0)).toBeNull();
  });

  test("a harvest raises the player's own ammunition, not the partner's", () => {
    const { view, self, early } = second({ tiles: tilesWith(0, RIPE) });

    early.foresee(view, self, harvest(0), 0);
    const shown = early.apply(view, self, 10);

    expect(shown.byproducts.carrot).toBeGreaterThan(5);
    expect(shown.second.byproducts.carrot).toBe(0);
  });

  test("fitting a blueprint shows on the player's own crossbow as the server will, and not on the partner's", () => {
    const owned = { ...NO_OUTFIT, blueprints: ["twinBolts", "barbed"], fitted: { ...NO_OUTFIT.fitted, crossbow: "twinBolts" } } as const;
    const world = testWorld({ farm: { phase: "morning", outfit: owned, second: { ...kit(5), outfit: owned } }, two: tileCenter(0) });
    const [view, self, early] = [seatFarm(viewOf(world, 0), 1), playerIn(world, 1), createEarly()];
    const fit = { type: "fit", holder: "crossbow", blueprint: "barbed" } as const;

    early.foresee(view, self, fit, 0);
    const shown = early.apply(view, self, 10);

    expect(shown.outfit).toEqual(seatFarm(applyAction(world, 1, fit).farm, 1).outfit);
    expect([shown.outfit.fitted.crossbow, shown.second.outfit.fitted.crossbow]).toEqual(["barbed", "twinBolts"]);
  });
});
