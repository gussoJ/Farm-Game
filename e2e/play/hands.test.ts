// What the script notes as "walking, but held": a player who stands still with keys down, not one who turned round and passes the spot they set off from.
import type { Page } from "@playwright/test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAction } from "../../shared/actions";
import { viewOf } from "../../shared/snapshot";
import { distance, type Point, type Structure, type World } from "../../shared/state";
import { playerIn, run, testWorld } from "../../shared/testWorld";
import { TICK_HZ } from "../../shared/tuning";
import { squareAt } from "../../shared/world";
import type { Eyes } from "./eyes";
import { createHands, wayPast } from "./hands";
import { createNotes } from "./notes";
import { SKILLS } from "./options";

const TICK_MS = 1000 / TICK_HZ;
const LEFT = { x: -1, z: 0 } as const;
const RIGHT = { x: 1, z: 0 } as const;
/** The tick at which the player reads where it is and turns round, and how much later the server hears it, in ticks. */
const LOOKED = 10;
const HEARD_AFTER = 1.75;

const PAGE = { viewportSize: () => null, keyboard: { down: () => Promise.resolve(), up: () => Promise.resolve() } } as unknown as Page;

/** The server's word on every tick: a player who walks left, and turns right a moment after LOOKED. */
function turning(): readonly World[] {
  let world = applyAction(testWorld({ one: { x: 2.5, z: -5 }, two: { x: 11, z: 11 } }), 0, { type: "move", ...LEFT, seq: 1, sprint: false, after: 0 });
  return Array.from({ length: 40 }, (_, tick) => {
    if (tick === LOOKED + 1) world = applyAction(world, 0, { type: "move", ...RIGHT, seq: 2, sprint: false, after: LOOKED + HEARD_AFTER });
    const now = world;
    world = run(world, 1 / TICK_HZ);
    return now;
  });
}

/** How far into that tick, in ms, so the next look comes six ticks later. */
const INTO_TICK = 30;

/** What a player notes who sets off to the right at LOOKED, with these words from the server. */
async function noted(words: readonly World[]): Promise<string> {
  vi.useFakeTimers({ now: INTO_TICK });
  const world = () => words[LOOKED + Math.floor(Date.now() / TICK_MS)] ?? testWorld();
  const eyes: Eyes = { view: () => viewOf(world(), 0), me: () => playerIn(world(), 0), partner: () => playerIn(world(), 1), events: () => [], closed: () => false, drops: () => 0 };
  const notes = createNotes(() => 0);
  const walked = createHands(PAGE, eyes, notes, SKILLS.average, () => 0.5).walkTo({ x: 6, z: -5 });
  await vi.runAllTimersAsync();
  await walked;
  return notes.summary();
}

describe("a walk past what the pair has built", () => {
  const START = { x: -5, z: -4 };
  const GOAL = { x: 6, z: -4 };
  /** Where the keys take a player from START in the game itself, looking again as often as the script does. */
  const walked = (structures: readonly Structure[]): Point => {
    let world = testWorld({ farm: { structures }, one: START, two: { x: 11, z: 11 } });
    for (let look = 1; look <= 20 && distance(playerIn(world, 0), GOAL) > 0.6; look += 1) {
      const way = wayPast(viewOf(world, 0), playerIn(world, 0), GOAL);
      world = run(applyAction(world, 0, { type: "move", ...way, seq: look, sprint: false, after: 0 }), 0.3);
    }
    return playerIn(world, 0);
  };
  const standing = (kind: Structure["kind"], spots: readonly Point[]): readonly Structure[] => spots.map((spot, index) => ({ id: 900 + index, kind, square: squareAt(spot) ?? 0, hp: 100, cooldown: 0 }));

  it("goes round a turret right in the way, and round a wall", () => {
    expect(distance(walked([]), GOAL)).toBeLessThan(1);
    expect(distance(walked(standing("turret", [{ x: 0, z: -4 }])), GOAL)).toBeLessThan(1);
    expect(distance(walked(standing("wall", [{ x: 0, z: -4 }])), GOAL)).toBeLessThan(1);
  });

  it("goes round two turrets side by side", () => {
    expect(distance(walked(standing("turret", [{ x: 0, z: -4 }, { x: 0, z: -5.4 }])), GOAL)).toBeLessThan(1);
  });
});

describe("a player with walking keys down", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is not noted as held for passing, just after turning round, the spot it set off from", async () => {
    const words = turning();
    const [from, after] = [words[LOOKED], words[LOOKED + 6]].map((world) => playerIn(world ?? testWorld(), 0));
    if (!from || !after) throw new Error("the walk is too short");
    expect(distance(from, after)).toBeLessThan(0.05);

    expect(await noted(words)).not.toContain("walking, but held");
  });

  it("is noted as held when it stays where it was", async () => {
    const still = Array.from({ length: 40 }, () => testWorld({ one: { x: 2.5, z: -5 }, two: { x: 11, z: 11 } }));

    expect(await noted(still)).toContain("walking, but held at 2.5, -5.0");
  });
});
