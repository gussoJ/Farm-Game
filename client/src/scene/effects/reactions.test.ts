import { Vector3 } from "three";
import { expect, test, vi } from "vitest";
import type { GameEvent } from "../../../../shared/state";
import { phase2EventOf } from "../phase2";
import { GLOWING } from "./bursts";
import { createCombatEffects } from "./combat";
import { createReactions } from "./reactions";

type Hit = Extract<GameEvent, { type: "hit" | "killed" }>;
const HIT: Hit = { type: "hit", enemy: "beetle", id: 7, slot: 0, damage: 70, angle: 0, poise: 9, weak: false, armored: false, x: 3, z: 4 };

/** Both halves of the effects as the scene feeds them: every event to the reactions, and a beetle's or spitter's to the combat effects too. */
function numbersFor(event: Hit): readonly number[] {
  const numbers: number[] = [];
  const particles = { emit: vi.fn() };
  const tools = {
    ...{ solid: particles, puffs: particles, glowing: particles, numbers: { add: (value: number) => numbers.push(value) }, stains: { add: vi.fn() }, shake: { add: vi.fn() }, flashes: { show: vi.fn() } },
    ...{ flights: {}, freeze: vi.fn(), hold: vi.fn(), hands: (_slot: number, target: Vector3) => target, muzzle: () => 0, turretMuzzle: () => null, crowAt: () => null, enemyAt: () => null, ownSpot: () => null },
  };
  createReactions(tools as unknown as Parameters<typeof createReactions>[0]).react(event, true);
  const picture = phase2EventOf(event, new Set());
  if (picture) createCombatEffects(tools as unknown as Parameters<typeof createCombatEffects>[0]).react(picture, true);
  return numbers;
}

test("a hit shows its damage once, whatever was hit", () => {
  expect(numbersFor({ ...HIT, enemy: "slug" })).toEqual([70]);
  expect(numbersFor(HIT)).toEqual([70]);
  expect(numbersFor({ ...HIT, enemy: "spitter", weak: true })).toEqual([70]);
});

test("crossfire leaves the same cross on a pest whoever fired, and a plain hit leaves none", () => {
  const cross = (event: Hit, own: boolean): number => {
    const glowing = { emit: vi.fn() };
    const other = { emit: vi.fn() };
    const tools = { solid: other, puffs: other, glowing, numbers: { add: vi.fn() }, crowAt: () => null };
    createReactions(tools as unknown as Parameters<typeof createReactions>[0]).react(event, own);
    return glowing.emit.mock.calls.filter(([burst]) => burst === GLOWING.cross).length;
  };

  for (const enemy of ["slug", "beetle"] as const) {
    expect(cross({ ...HIT, enemy, crossed: true }, true)).toBe(4);
    expect(cross({ ...HIT, enemy, crossed: true }, false)).toBe(4);
    expect(cross({ ...HIT, enemy }, true)).toBe(0);
  }
});

test("a kill shows its damage once too", () => {
  expect(numbersFor({ ...HIT, type: "killed" })).toEqual([70]);
});
