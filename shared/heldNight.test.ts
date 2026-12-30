// A night nobody fights, docs/PHASE17.md section 5: what `heldNight` plays and what it reports.
import { describe, expect, test } from "vitest";
import { duskOf, heldNight } from "./heldNight";
import { waysOf } from "./nights";
import { EMPTY_TILE, type Farm, NO_TECH } from "./state";
import { bareFarm } from "./testWorld";
import { ELITE_EVERY, STARS, WELL } from "./tuning";
import { squareAt } from "./world";

/** A farm with this many carrots on its first tiles, late enough for full nights. */
const planted = (crops: number, changes: Partial<Farm> = {}): Farm => ({
  ...bareFarm(),
  tiles: bareFarm().tiles.map((tile, index) => (index < crops ? { ...EMPTY_TILE, crop: "carrot" as const, grown: 1 } : tile)),
  ...changes,
});
const ROUND = 12;

describe("the dusk before a watched night", () => {
  test("is that round's, with tonight planned from the seed as the end of a day plans it", () => {
    const dusk = duskOf(planted(24), ROUND, 7);

    expect(dusk).toMatchObject({ day: ROUND, phase: "dusk" });
    expect(dusk.tonight).toMatchObject({ next: 0 });
    expect(waysOf(dusk.tonight ?? { waves: [] }).length).toBeGreaterThan(0);
    expect(duskOf(planted(24), ROUND, 7)).toEqual(dusk);
    expect(duskOf(planted(24), ROUND, 8).tonight).not.toEqual(dusk.tonight);
  });
});

describe("a night with no player acting", () => {
  test("plays the night that dusk planned to its end and reports the crops that stood and those lost", () => {
    const farm = planted(24);

    const night = heldNight(farm, ROUND, 3);

    expect(night.kind).toBe(duskOf(farm, ROUND, 3).tonight?.kind);
    expect(night.crops).toBe(24);
    expect(night.lost).toBeGreaterThan(0);
    expect(night.lost).toBeLessThanOrEqual(24);
    expect(night.fieldStar).toBe(night.lost <= Math.floor(24 * STARS.fieldLost));
  });

  test("is the same night every time for the same farm, round and seed", () => {
    expect(heldNight(planted(24), ROUND, 5)).toEqual(heldNight(planted(24), ROUND, 5));
  });

  test("with nothing to defend it, a farm at round 12 is not held", () => {
    const night = heldNight(planted(24), ROUND, 3);

    expect(night.ordinary).toBe(true);
    expect(night.held).toBe(false);
  });

  test("counts the health the two lose and who goes down, standing by the well all the while", () => {
    const nights = [1, 2, 3, 4].map((seed) => heldNight(planted(24), ROUND, seed));

    expect(nights.some(({ hpLost }) => hpLost > 0)).toBe(true);
    for (const night of nights) {
      expect(night.hpLost).toBeGreaterThanOrEqual(0);
      expect(new Set(night.downed).size).toBe(night.downed.length);
      if (night.downed.length > 0) expect(night.held).toBe(false);
      if (night.hpLost === 0) expect(night.downed).toEqual([]);
    }
  });

  /** Tonight with nobody in it. */
  const emptied = (dusk: Farm): Farm => ({ ...dusk, tonight: dusk.tonight && { ...dusk.tonight, waves: dusk.tonight.waves.map((wave) => ({ ...wave, slugs: [], crows: 0, squads: [], elite: undefined })) } });

  test("is held when it is ordinary, the Field star is earned and nobody went down: a night nothing comes on", () => {
    const quiet = heldNight(planted(1), 1, 1, emptied);

    expect(quiet).toMatchObject({ ordinary: true, crops: 1, lost: 0, fieldStar: true, hpLost: 0, downed: [], held: true });
  });

  test("an elite's night is never held, whatever is lost", () => {
    const night = heldNight(planted(24), ELITE_EVERY, 3, emptied);

    expect(night).toMatchObject({ ordinary: false, lost: 0, fieldStar: true, downed: [], held: false });
  });

  test("lets the pair move what it built at dusk, once the ways in are named", () => {
    const post = squareAt({ x: WELL.x + 3, z: WELL.z + 3 }) ?? -1;
    let named: readonly string[] = [];

    heldNight(planted(24, { tech: { ...NO_TECH, turret: 1 } }), ROUND, 3, (dusk) => {
      named = waysOf(dusk.tonight ?? { waves: [] });
      return { ...dusk, structures: [{ id: dusk.nextId, kind: "turret", square: post, hp: 0, cooldown: 0 }], nextId: dusk.nextId + 1 };
    });

    expect(named.length).toBeGreaterThan(0);
  });
});
