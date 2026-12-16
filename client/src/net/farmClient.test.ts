import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import type { Farm } from "../../../shared/state";
import { testWorld } from "../../../shared/testWorld";
import { COOK_SECONDS, KITCHEN } from "../../../shared/tuning";
import { viewAfter, wouldWork } from "./farmClient";

const atStove = { x: KITCHEN.stoves[0].x, z: KITCHEN.stoves[0].z + 0.9 };
const view = (farm: Partial<Farm>) => viewOf(testWorld({ farm, one: atStove }), 0);

describe("the farm between two messages from the server", () => {
  test("a dish can be taken the moment it is done, not at the next message", () => {
    const almost = view({ stoves: [{ dish: "soup", seconds: COOK_SECONDS - 0.5 }, null] });
    const take = { type: "interact", down: true, tile: null, dish: null } as const;
    const can = (at: typeof almost) => at.players[0] !== undefined && wouldWork(at, at.players[0], take);

    expect(can(almost)).toBe(false);
    expect(can(viewAfter(almost, 0.6))).toBe(true);
  });

  test("the clock and the stoves run on together, and the clock stops at zero", () => {
    const later = viewAfter(view({ secondsLeft: 2, stoves: [{ dish: "soup", seconds: 1 }, null] }), 3);

    expect(later.secondsLeft).toBe(0);
    expect(later.stoves).toEqual([{ dish: "soup", seconds: 4 }, null]);
  });

  test.each([
    ["in the morning", { phase: "morning" } as const, 2],
    ["while a player is missing", {}, 1],
  ])("nothing runs %s", (_when, farm, players) => {
    const before = view({ stoves: [{ dish: "soup", seconds: 1 }, null], ...farm });
    const still = { ...before, players: before.players.slice(0, players) };

    expect(viewAfter(still, 5)).toBe(still);
  });
});
