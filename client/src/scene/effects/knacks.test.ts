import { describe, expect, test } from "vitest";
import { squareAt, squareCenter } from "../../../../shared/field";
import { bodyOf, EMPTY_TREE, type KnackId } from "../../../../shared/skills";
import { NO_OUTFIT } from "../../../../shared/state";
import { aStructure } from "../../../../shared/testWorld";
import { createKnackWatch, liftOver, type Mover } from "./knacks";

const SQUARE = squareAt({ x: 0, z: -4 }) ?? -1;
const MIDDLE = squareCenter(SQUARE);
const wall = aStructure({ square: SQUARE });
const mover = (knacks: readonly KnackId[], changes: Partial<Mover> = {}): Mover => ({
  ...{ slot: 0, x: -5, z: -4, rolling: false, dodge: 0, safe: false, downed: false, sprinting: false, tool: "shooter", empowered: false },
  knacks: bodyOf(NO_OUTFIT, { ...EMPTY_TREE, knacks }).knacks,
  ...changes,
});
const FRAME = 1 / 60;

describe("how high a farmer is over a wall", () => {
  const at = (x: number, structures = [wall]) => liftOver({ x: MIDDLE.x + x, z: MIDDLE.z }, structures);

  test("on the ground while leaning on it, highest over its middle, and up and down alike", () => {
    expect([at(-1.051), at(1.051), at(-3)]).toEqual([0, 0, 0]);
    expect(at(-0.5)).toBeCloseTo(at(0.5), 9);
    expect(at(-0.9)).toBeLessThan(at(-0.6));
    expect(at(-0.6)).toBeLessThan(at(0));
  });

  test("no dip between two walls side by side", () => {
    expect(at(0.7, [wall, aStructure({ id: 4, square: SQUARE + 1 })])).toBeGreaterThan(at(0) * 0.95);
  });

  test("a turret or a sprinkler lifts nobody", () => {
    expect(at(0, [aStructure({ square: SQUARE, kind: "turret" })])).toBe(0);
  });
});

describe("what a knack shows", () => {
  /** The signs of these frames, one after the other. */
  function watch(frames: readonly (readonly Mover[])[], structures = [wall]) {
    const knacks = createKnackWatch();
    return { knacks, seen: frames.map((movers) => knacks.see(movers, structures, FRAME)) };
  }

  test("Vault: one puff on the wall a dodge clears, as the farmer comes over it", () => {
    const way = [-1.5, -0.9, -0.5, 0, 0.5, 1.2].map((x) => [mover(["vault"], { x: MIDDLE.x + x, z: MIDDLE.z, rolling: true, dodge: 1 })]);

    const { seen } = watch(way);

    expect(seen.flat()).toEqual([{ kind: "cleared", slot: 0, x: MIDDLE.x, z: MIDDLE.z }]);
  });

  test("Flow: a dodge paid for with the doubled shot says so at its start and glows to its end, also right behind another", () => {
    const flow = (changes: Partial<Mover>) => [mover(["flow"], changes)];
    const { knacks, seen } = watch([flow({ rolling: true, dodge: 8, empowered: true }), flow({ rolling: true, dodge: 1 })], []);

    expect(seen[1]).toMatchObject([{ kind: "flowed", slot: 0 }]);
    knacks.see(flow({ rolling: true, dodge: 5 }), [], FRAME);
    expect(knacks.isFlowing(0)).toBe(true);
    knacks.see(flow({}), [], FRAME);
    expect(knacks.isFlowing(0)).toBe(false);
  });

  test("Flow says nothing for a dodge that was paid for, or without the knack", () => {
    const paid = watch([[mover(["flow"])], [mover(["flow"], { rolling: true, dodge: 1 })]], []);
    const without = watch([[mover([], { empowered: true })], [mover([], { rolling: true, dodge: 1 })]], []);

    expect([...paid.seen, ...without.seen].flat()).toEqual([]);
    expect(without.knacks.isFlowing(0)).toBe(false);
  });

  test("Strong back: a puff at every heavy step with the mortar in hand, none with a light weapon, in a sprint or without it", () => {
    const walked = (knacks: readonly KnackId[], changes: Partial<Mover>) => {
      const way = Array.from({ length: 61 }, (_, frame) => [mover(knacks, { x: -5 + frame * 0.08, ...changes })]);
      return watch(way, []).seen.flat().map(({ kind }) => kind);
    };

    expect(walked(["strongBack"], { tool: "mortar" })).toEqual(["trod", "trod", "trod"]);
    expect([...walked(["strongBack"], { tool: "crossbow" }), ...walked(["strongBack"], { tool: "mortar", sprinting: true }), ...walked([], { tool: "mortar" })]).toEqual([]);
  });

  test("Lend a hand: whoever was just helped up is lit for as long as nothing can hurt them, and not a frame longer", () => {
    const knacks = createKnackWatch();
    const lit = (changes: Partial<Mover>, seconds = 0.1) => knacks.see([mover([], changes)], [], seconds).filter(({ kind }) => kind === "guarded").length;

    expect(lit({ safe: true })).toBe(0);
    knacks.revived(0);
    expect(lit({ safe: true })).toBeGreaterThan(0);
    expect(lit({ safe: false })).toBe(0);
    // Safe again later, from a hit or a dodge: that is not the helper's doing.
    expect(lit({ safe: true })).toBe(0);
  });

  test("a farmer who leaves is forgotten", () => {
    const { seen } = watch([[mover(["flow"], { empowered: true })], [], [mover(["flow"], { rolling: true, dodge: 1 })]], []);

    expect(seen.flat()).toEqual([]);
  });
});
