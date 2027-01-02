import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import type { Farm, GameEvent } from "../../../shared/state";
import { aBeetle, aCrow, aSlug, aSpitter, testWorld } from "../../../shared/testWorld";
import { createDowns } from "./downs";

const viewWith = (farm: Partial<Farm> = {}) => viewOf(testWorld({ farm }), 0);
const hurt = (by: number, slot: 0 | 1 = 0): GameEvent => ({ type: "hurt", slot, by, damage: 30, angle: 0, x: 0, z: 0 });

describe("what got a player who is down", () => {
  const ANN = { slot: 0, name: "Ann" } as const;
  const BOB = { slot: 1, name: "Bob" } as const;

  test("is named to the player and to the partner", () => {
    const downs = createDowns();
    downs.react(hurt(7, 1), viewWith({ spitters: [aSpitter({ id: 7 })] }));

    expect(downs.toSelf(BOB)).toBe("A spitter got you. Your partner can help you up");
    expect(downs.toPartner(BOB)).toBe("A spitter got Bob! Go and help");
  });

  test("goes by every enemy's own name", () => {
    const farm = { slugs: [aSlug({ id: 1 })], crows: [aCrow({ id: 2 }), aCrow({ id: 3, queen: true })], beetles: [aBeetle({ id: 4 }), aBeetle({ id: 5, elite: true })] };
    const names = [1, 2, 3, 4, 5].map((id) => {
      const downs = createDowns();
      downs.react(hurt(id), viewWith(farm));
      return downs.toPartner(ANN);
    });

    expect(names).toEqual(["A slug", "A crow", "The Magpie Queen", "A beetle", "Old Ironback"].map((who) => `${who} got Ann! Go and help`));
  });

  test("is still a bloated slug once its burst has left nothing of it", () => {
    const downs = createDowns();
    for (const event of [{ type: "popped", id: 9, swelled: true, x: 0, z: 0 } as const, hurt(9)]) downs.react(event, viewWith());

    expect(downs.toPartner(ANN)).toBe("A bloated slug got Ann! Go and help");
  });

  test("is the last thing that hurt them, and each player has their own", () => {
    const downs = createDowns();
    const view = viewWith({ slugs: [aSlug({ id: 1 })], beetles: [aBeetle({ id: 4 })] });
    for (const event of [hurt(4), hurt(1), hurt(4, 1)]) downs.react(event, view);

    expect(downs.toPartner(ANN)).toBe("A slug got Ann! Go and help");
    expect(downs.toPartner(BOB)).toBe("A beetle got Bob! Go and help");
  });

  test("a glob that lands after its spitter died is still a spitter's", () => {
    const downs = createDowns();
    downs.react({ type: "killed", slot: 0, enemy: "spitter", id: 7, damage: 9, angle: 0, x: 0, z: 0, poise: 0, weak: false, armored: false }, viewWith());
    downs.react(hurt(7), viewWith());

    expect(downs.toSelf(ANN)).toBe("A spitter got you. Your partner can help you up");
  });

  test("with nobody left to help, the words say only what got each of them", () => {
    const downs = createDowns();
    const view = viewWith({ slugs: [aSlug({ id: 1 })], crows: [aCrow({ id: 2 })] });
    for (const event of [hurt(1), hurt(2, 1)]) downs.react(event, view);

    expect(downs.toSelf(ANN, true)).toBe("A slug got you");
    expect(downs.toPartner(BOB, true)).toBe("A crow got Bob");
    expect(createDowns().toSelf(ANN, true)).toBe("You are down");
    expect(createDowns().toPartner(BOB, true)).toBe("Bob is down");
  });

  test("not known, as after a reload, the old words stand", () => {
    const downs = createDowns();

    expect(downs.toSelf(ANN)).toBe("You are down. Your partner can help you up");
    expect(downs.toPartner(BOB)).toBe("Bob is down! Go and help");
  });
});
