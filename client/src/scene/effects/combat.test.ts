import type { Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Slot } from "../../../../shared/state";
import type { Phase2Event } from "../phase2";
import { GLOWING, PUFFS, SOLID } from "./bursts";
import { createCombatEffects } from "./combat";

const FRAME = 1 / 60;
const PERFECT: Phase2Event = { type: "perfectDodge", slot: 0 };
const nameOf = (burst: unknown): string => [GLOWING, PUFFS, SOLID].flatMap((kinds) => Object.entries(kinds)).find(([, each]) => each === burst)?.[0] ?? "unknown";

/** The effects, with everything they set off written down by name. */
function staged() {
  const emitted: string[] = [];
  const numbers: number[] = [];
  const particles = { emit: (burst: unknown) => emitted.push(nameOf(burst)) };
  const tools = {
    ...{ solid: particles, puffs: particles, glowing: particles, numbers: { add: (value: number) => numbers.push(value) }, stains: { add: vi.fn() }, shake: { add: vi.fn() }, flashes: { show: vi.fn() } },
    ...{ hold: vi.fn(), muzzle: (_slot: Slot, target: Vector3) => target.set(0, 1, 0).x, enemyAt: () => null, ownSpot: () => null },
  };
  const combat = createCombatEffects(tools as unknown as Parameters<typeof createCombatEffects>[0]);
  /** Glints that left a barrel in this many seconds, with the doubled shot in this player's hands or not. */
  const glints = (seconds: number, empowered: boolean, slot: Slot = 0): number => {
    const before = emitted.filter((name) => name === "charged").length;
    for (let passed = 0; passed < seconds; passed += FRAME) combat.update(FRAME, [{ slot, empowered }]);
    return emitted.filter((name) => name === "charged").length - before;
  };
  return { combat, emitted, numbers, glints };
}

beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("the glow in the barrel after a perfect dodge", () => {
  test("lasts as long as the shot is doubled, however long this body keeps it, and ends with it", () => {
    const { combat, glints } = staged();
    combat.react(PERFECT, true);

    expect(glints(3.9, true)).toBeGreaterThan(200);
    expect(glints(0.5, false)).toBe(0);
    expect(glints(0.5, true)).toBe(0);
  });

  test("ends at once with the shot, before the server has heard of it", () => {
    const { combat, glints } = staged();
    combat.react(PERFECT, true);

    combat.fired(0);

    expect(glints(0.5, true)).toBe(0);
  });

  test("shows only to whoever dodged", () => {
    const { combat, glints } = staged();

    combat.react(PERFECT, false);

    expect(glints(0.5, true)).toBe(0);
  });
});

describe("a hit on a beetle", () => {
  const hit = { type: "struck", enemy: "beetle", id: 7, x: 1, z: 1, angle: 0, weak: false, armored: false } as const;

  test("a shoulder in its side raises dust and shows no number", () => {
    const { combat, emitted, numbers } = staged();

    combat.react({ ...hit, damage: 0 } as Phase2Event, true);

    expect([emitted, numbers]).toEqual([["scuff"], []]);
  });

  test("a shot that goes whole through armor breaks pieces off the shell and shows its number", () => {
    const { combat, emitted, numbers } = staged();

    combat.react({ ...hit, damage: 18, through: true } as Phase2Event, true);

    expect(emitted).toEqual(["shell", "clink", "impact"]);
    expect(numbers).toEqual([18]);
  });
});
