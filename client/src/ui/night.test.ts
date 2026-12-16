import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import type { Farm } from "../../../shared/state";
import { stepWorld } from "../../../shared/simulation";
import { aCrow, aSlug, testWorld } from "../../../shared/testWorld";
import { NIGHT_SECONDS, TICK_HZ } from "../../../shared/tuning";
import { lastEnemies, nightNews } from "./night";

const viewWith = (farm: Partial<Farm>) => viewOf(testWorld({ farm: { phase: "night", secondsLeft: 20, ...farm } }), 0);

describe("the end of a night", () => {
  test("is counted only once the last wave has come", () => {
    const slugs = [aSlug(), aSlug({ id: 4 })];

    expect(nightNews(viewWith({ slugs, slugsToCome: 1 }))).toBeNull();
    expect(nightNews(viewWith({ slugs, crowsToCome: 1 }))).toBeNull();
    expect(nightNews(viewWith({ slugs, crows: [aCrow()] }))).toEqual({ kind: "left", text: "2 slugs and 1 crow left" });
    expect(nightNews(viewWith({ crows: [aCrow()] }))?.text).toBe("1 crow left");
  });

  test("says when the rest is only on its way out", () => {
    expect(nightNews(viewWith({ slugs: [aSlug({ full: true })] }))).toEqual({ kind: "leaving", text: "The last one is leaving" });
    expect(nightNews(viewWith({ slugs: [aSlug({ full: true }), aSlug({ id: 4 })] }))?.kind).toBe("left");
  });

  test("promises dawn once everyone is gone, and not in a lull between two waves", () => {
    expect(nightNews(viewWith({}))?.kind).toBe("dawn");
    expect(nightNews(viewWith({ slugsToCome: 2 }))).toBeNull();
    expect(nightNews(viewWith({ phase: "day" }))).toBeNull();
  });

  test.each([1, 5, 12])("never counts while the rules still have more to send, on day %i", (day) => {
    let world = testWorld({ farm: { phase: "night", secondsLeft: NIGHT_SECONDS, day, slugsToCome: 9, crowsToCome: 3, nextCrowIn: 30 }, one: { x: 11, z: 11 }, two: { x: 11, z: -11 } });
    for (let tick = 0; tick < (NIGHT_SECONDS - 1) * TICK_HZ; tick += 1) {
      world = stepWorld(world, 1 / TICK_HZ);
      if (world.farm.slugsToCome + world.farm.crowsToCome > 0) expect(nightNews(viewOf(world, 0))).toBeNull();
    }
  });
});

describe("arrows to the last enemies", () => {
  test("are for the few that nobody is close to", () => {
    const slugs = [aSlug({ id: 1, x: 9, z: 9 }), aSlug({ id: 2, x: 0, z: 1 })];

    expect(lastEnemies(viewWith({ slugs }), { x: 0, z: 0 })).toEqual([{ id: 1, enemy: "slug", x: 9, z: 9 }]);
    expect(lastEnemies(viewWith({ slugs }), undefined)).toHaveLength(2);
  });

  test("wait until only a few are left, and skip the ones that are leaving", () => {
    const many = [1, 2, 3, 4].map((id) => aSlug({ id, x: 9 }));

    expect(lastEnemies(viewWith({ slugs: many }), undefined)).toEqual([]);
    expect(lastEnemies(viewWith({ slugs: many.slice(1) }), undefined)).toHaveLength(3);
    expect(lastEnemies(viewWith({ slugs: [aSlug({ full: true }), aSlug({ id: 4 })] }), undefined).map(({ id }) => id)).toEqual([4]);
  });
});
