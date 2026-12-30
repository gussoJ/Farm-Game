import { Matrix4, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import type { Drop } from "../../../shared/rare";
import { WOBBLER } from "../../../shared/tuning";
import { TOY, TOY_PIECES } from "../art/toy";
import type { ItemKind, Items } from "./items";
import { createLying } from "./lying";
import { createSwing } from "./swing";
import { createSwooshes } from "./swoosh";
import { createToyInHand, drawToy } from "./toy";

const FRAME = 1 / 60;

/** Stands in for the farm's small things: remembers what was drawn and where. */
function counter() {
  const drawn: { readonly kind: ItemKind; readonly at: Vector3; readonly way: Vector3 }[] = [];
  const draw = (kind: ItemKind, matrix: Matrix4) => {
    drawn.push({ kind, at: new Vector3().setFromMatrixPosition(matrix), way: new Vector3().setFromMatrixColumn(matrix, 2).normalize() });
  };
  return { drawn, items: { draw } as unknown as Items };
}

describe("the Pink Wobbler, drawn", () => {
  test("is every piece once, end to end", () => {
    const { drawn, items } = counter();

    const end = new Vector3().setFromMatrixPosition(drawToy(items, new Matrix4(), 0, 0));

    expect(drawn.map(({ kind }) => kind)).toEqual(TOY_PIECES);
    drawn.forEach(({ at }, piece) => {
      expect(at.z).toBeCloseTo(piece * TOY.length);
    });
    expect(end.z).toBeCloseTo(TOY.pieces * TOY.length);
  });

  test("bends evenly along its length, to the side it is told", () => {
    const { drawn, items } = counter();
    drawToy(items, new Matrix4(), 1, 0);

    const turns = drawn.map(({ way }) => Math.atan2(way.x, way.z));

    expect(turns[0]).toBeCloseTo(0);
    expect(turns.at(-1)).toBeCloseTo(1);
    expect(turns).toEqual([...turns].sort((a, b) => a - b));
  });
});

describe("in the hand of a farmer who looks along +z", () => {
  /** Left is +x and ahead is +z, from a chest 1.4 m up. */
  const locate = ([left, up, ahead]: readonly [number, number, number], into: Vector3) => into.set(left, 1.4 + up, ahead);
  const swung = () => {
    const toy = createToyInHand(locate);
    const swing = createSwing();
    const hand = new Vector3();
    const { items } = counter();
    const tipAfter = (frames: number) => {
      for (let frame = 0; frame < frames; frame += 1) toy.aim(0, hand, FRAME, swing.step(FRAME));
      toy.draw(items, hand, 1, 1);
      return toy.tip(new Vector3());
    };
    return { swing, tipAfter };
  };

  test("its end rests to the right and goes over to the left with a swing", () => {
    const { swing, tipAfter } = swung();
    expect(tipAfter(30).x).toBeLessThan(-0.6);

    swing.start(WOBBLER.levels[0].cooldown);

    expect(tipAfter(20).x).toBeGreaterThan(0.6);
  });

  test("its end never reaches further than what a swing hits", () => {
    const { swing, tipAfter } = swung();
    swing.start(WOBBLER.levels[0].cooldown);
    const far = Array.from({ length: 27 }, () => tipAfter(1)).map(({ x, z }) => Math.hypot(x, z));

    expect(Math.max(...far)).toBeLessThan(WOBBLER.reach);
    expect(Math.max(...far)).toBeGreaterThan(1);
  });
});

describe("lying where a pest died", () => {
  const drop: Drop = { id: 9, kind: "wobbler", crop: "carrot", x: 3, z: -4 };
  const heights = (seconds: number, calm: boolean) => {
    const lying = createLying();
    return Array.from({ length: Math.round(seconds / FRAME) }, () => {
      const { drawn, items } = counter();
      lying.update(items, [drop], FRAME, calm);
      return drawn[0]?.at ?? new Vector3(NaN);
    });
  };

  test("jumps up out of the pest, lands on its spot, and hops again now and then", () => {
    const all = heights(5, false);

    expect(Math.max(...all.slice(0, 40).map(({ y }) => y))).toBeGreaterThan(1.2);
    expect(all.at(45)?.y).toBeCloseTo(0);
    expect(Math.max(...all.slice(60).map(({ y }) => y))).toBeGreaterThan(0.15);
    for (const { x, z } of all) expect([x, z]).toEqual([3, -4]);
  });

  test("stands still once it has landed, when less motion is asked for", () => {
    expect(Math.max(...heights(5, true).slice(60).map(({ y }) => y))).toBe(0);
  });

  test("a crate hops the same way, and stands on its floor", () => {
    const lying = createLying();
    const up = new Vector3();
    const { items } = counter();
    const seen: { readonly kind: ItemKind; readonly y: number }[] = [];
    Object.assign(items, { draw: (kind: ItemKind, matrix: Matrix4) => {
      up.setFromMatrixColumn(matrix, 1).normalize();
      seen.push({ kind, y: matrix.elements[13] });
    } });

    for (let frame = 0; frame < 60; frame += 1) lying.update(items, [{ ...drop, kind: "ribbonCrate" }], FRAME, false);

    expect(new Set(seen.map(({ kind }) => kind))).toEqual(new Set(["RibbonCrate"]));
    expect(Math.max(...seen.map(({ y }) => y))).toBeGreaterThan(1.2);
    expect(up.y).toBeGreaterThan(0.97);
  });

  test("is gone with its rings once somebody has it", () => {
    const lying = createLying();
    const { drawn, items } = counter();
    for (let frame = 0; frame < 30; frame += 1) lying.update(items, [drop], FRAME, false);
    expect(lying.mesh.visible).toBe(true);
    drawn.length = 0;

    for (let frame = 0; frame < 60; frame += 1) lying.update(items, [], FRAME, false);

    expect(drawn).toEqual([]);
    expect(lying.mesh.visible).toBe(false);
  });
});

test("a swoosh follows whoever swung, and is gone well before the next", () => {
  const feet = { x: 1, z: 2 };
  const swooshes = createSwooshes(() => feet);
  const [first, second] = swooshes.group.children;
  swooshes.show(0, 0, 1);
  feet.x = 5;
  swooshes.update(FRAME);

  expect(first?.visible).toBe(true);
  expect(second?.visible).toBe(false);
  expect(first?.position.x).toBe(5);

  for (let passed = 0; passed < WOBBLER.levels[2].cooldown - 0.1; passed += FRAME) swooshes.update(FRAME);
  expect(first?.visible).toBe(false);
});
