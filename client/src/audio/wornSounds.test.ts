import { describe, expect, test } from "vitest";
import { DEFAULT_LOOKS, type ExtraId, type Look, LOOKS } from "../../../shared/looks";
import { newPlayer, type Player } from "../../../shared/state";
import { createWornSounds } from "./wornSounds";

const wearing = (slot: 0 | 1, id: ExtraId): Player => {
  const look: readonly number[] = DEFAULT_LOOKS[slot].with(8, LOOKS.extras.findIndex((row) => row.id === id));
  return { ...newPlayer(slot, "Ann"), look: look as Look };
};
const dodge = (slot: 0 | 1) => ({ type: "rolled", slot }) as const;

describe("a whoopee cushion", () => {
  const players = [wearing(0, "whoopee"), wearing(1, "whoopee")];

  test("goes off at a dodge, and then not again for five seconds, however often one dodges", () => {
    const worn = createWornSounds();

    const heard = [0, 600, 2000, 4900, 5000, 5600].map((now) => worn.goesOff(dodge(0), players, now));

    expect(heard).toEqual([true, false, false, false, true, false]);
  });

  test("is each player's own", () => {
    const worn = createWornSounds();

    expect([worn.goesOff(dodge(0), players, 0), worn.goesOff(dodge(1), players, 100)]).toEqual([true, true]);
  });

  test("is heard from nobody else, and for nothing but a dodge", () => {
    const worn = createWornSounds();
    const others = [wearing(0, "pegLeg"), newPlayer(1, "Bob")];

    expect([worn.goesOff(dodge(0), others, 0), worn.goesOff(dodge(1), others, 0)]).toEqual([false, false]);
    expect(worn.goesOff({ type: "revived", slot: 0 }, players, 0)).toBe(false);
  });
});

test("a peg leg squeaks now and then as it walks: not at every step, and nobody else's does", () => {
  const squeaks = (extra: ExtraId | null) => {
    const worn = createWornSounds();
    return Array.from({ length: 60 }, () => worn.squeaksAt(extra)).filter(Boolean).length;
  };

  expect(squeaks("pegLeg")).toBeGreaterThan(4);
  expect(squeaks("pegLeg")).toBeLessThan(15);
  expect([squeaks("plunger"), squeaks(null)]).toEqual([0, 0]);
});
