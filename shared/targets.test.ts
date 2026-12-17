import { describe, expect, test } from "vitest";
import { choose, isShotBy, playerOptions } from "./targets";
import { newPlayer } from "./state";
import { aSlug, bareFarm } from "./testWorld";
import { TARGET_SHOT_SECONDS, TARGETS } from "./tuning";

const farm = { ...bareFarm(), phase: "night" as const, secondsLeft: 100 };
const one = { ...newPlayer(0, "One"), x: 4, z: 0 };
const two = { ...newPlayer(1, "Two"), x: -5, z: 0 };

describe("who an enemy goes for", () => {
  test("the nearer of two players, when nobody crowds either", () => {
    const slug = aSlug({ temper: "bold" });

    const goal = choose(slug, playerOptions(farm, TARGETS.bold, slug, [one, two]), []);

    expect(goal?.slot).toBe(0);
  });

  test("enemies share: with two others already nearer one player, the next goes for the other", () => {
    const slug = aSlug({ temper: "bold" });
    const rivals = [
      { x: 3, z: 0 },
      { x: 3.5, z: 0.5 },
    ];

    const goal = choose(slug, playerOptions(farm, TARGETS.bold, slug, [one, two]), rivals);

    expect(goal?.slot).toBe(1);
  });

  test("whoever shot it rises on its list for a while, then is forgotten", () => {
    const slug = aSlug({ temper: "greedy", foe: 1, foeUntil: farm.secondsLeft - TARGET_SHOT_SECONDS });

    expect(isShotBy({ ...farm, secondsLeft: farm.secondsLeft - 1 }, slug, 1)).toBe(true);
    expect(isShotBy({ ...farm, secondsLeft: farm.secondsLeft - TARGET_SHOT_SECONDS - 0.1 }, slug, 1)).toBe(false);
    expect(isShotBy(farm, slug, 0)).toBe(false);
  });

  test("a beetle goes for a turret before a player as far away, a spitter for the player", () => {
    const turret = { at: { x: -4, z: 0 }, what: "turret" };
    const player = { at: { x: 4, z: 0 }, what: "player" };
    const options = (row: { readonly player: number; readonly turret: number }) => [
      { ...turret, weight: row.turret },
      { ...player, weight: row.player },
    ];

    expect(choose({ x: 0, z: 0 }, options(TARGETS.beetle), [])).toBe("turret");
    expect(choose({ x: 0, z: 0 }, options(TARGETS.spitter), [])).toBe("player");
  });

  test("nothing worth anything is no choice at all", () => {
    expect(choose({ x: 0, z: 0 }, [{ at: { x: 1, z: 0 }, weight: 0, what: 1 }], [])).toBeUndefined();
  });
});
