import { describe, expect, it } from "vitest";
import type { View } from "../../shared/snapshot";
import { aSlug } from "../../shared/testWorld";
import { LEAP, TICK_HZ } from "../../shared/tuning";
import { createWatch, escape, wayOutOf } from "./danger";
import { SKILLS } from "./options";

const view = (more: Partial<View>) => ({ slugs: [], crows: [], beetles: [], lobs: [], ...more }) as unknown as View;

describe("play dangers", () => {
  it("steps away from where a glob will land", () => {
    const lobs = [{ id: 1, kind: "glob", from: { x: 9, z: 0 }, to: { x: 0.5, z: 0 }, since: 0, seconds: 1, by: 2 }];

    expect(escape(view({ lobs } as Partial<View>), { x: 0, z: 0 })).toEqual({ x: -1, z: 0 });
  });

  it("steps sideways out of a scraping beetle's charge lane, and ignores one aimed elsewhere", () => {
    const aimed = { id: 1, x: 0, z: 0, act: "scrape", angle: 0 };
    const away = { ...aimed, angle: Math.PI / 2 };

    expect(escape(view({ beetles: [aimed] } as unknown as Partial<View>), { x: 4, z: 0.3 })).toEqual({ x: 0, z: 1 });
    expect(escape(view({ beetles: [away] } as unknown as Partial<View>), { x: 4, z: 0.3 })).toBeNull();
  });

  it("backs out of a swelling bloated slug's ring, and minds no lane of it", () => {
    const slugs = [{ ...aSlug({ act: "windup", angle: 0 }), bloated: true }];

    expect(escape(view({ slugs }), { x: 0, z: 1.5 })).toEqual({ x: 0, z: 1 });
    expect(escape(view({ slugs }), { x: 3.2, z: 0 })).toBeNull();
  });

  it("backs off a beetle raising its shell", () => {
    const beetles = [{ id: 1, x: 0, z: 0, act: "raise", angle: 0 }];

    expect(escape(view({ beetles } as unknown as Partial<View>), { x: 0, z: 1.5 })).toEqual({ x: 0, z: 1 });
  });

  it("sees a bold slug's leap over its whole length, not only a lunge's", () => {
    const slugs = [aSlug({ x: 0, z: 0, act: "windup", angle: 0, temper: "bold" })];

    expect(escape(view({ slugs }), { x: LEAP.meters, z: 0.2 })).toEqual({ x: 0, z: 1 });
  });
});

describe("a player's eye for danger", () => {
  const SELF = { x: 2, z: 0.2 };
  const rearing = (tick: number, id = 1) => view({ tick, slugs: [aSlug({ id, x: 0, z: 0, act: "windup", angle: 0 })] });
  const skill = { ...SKILLS.average, notices: 0.8 };
  /** The ticks of a windup at which this player knows of it. */
  const knownAt = (dice: () => number, ticks = 14) => {
    const watch = createWatch(skill, dice);
    return Array.from({ length: ticks }, (_, tick) => tick).filter((tick) => wayOutOf(watch(rearing(tick)), SELF));
  };

  it("knows of an attack a reaction after it was first seen", () => {
    expect(knownAt(() => 0)[0]).toBe(skill.reaction[0] * TICK_HZ);
  });

  it("misses an attack once and for all, however often it looks", () => {
    const rolls = [0.9, 0, 0, 0, 0, 0, 0];

    expect(knownAt(() => rolls.shift() ?? 0)).toEqual([]);
  });

  it("gives the same enemy's next attack a new chance", () => {
    const rolls = [0.9, 0, 0, 0];
    const watch = createWatch(skill, () => rolls.shift() ?? 0);
    watch(rearing(0));

    watch(rearing(100));

    expect(watch(rearing(108))).toHaveLength(1);
  });

  it("watches an attack meant for someone else, so nobody walks into it", () => {
    const watch = createWatch(skill, () => 0);
    const elsewhere = { x: 2, z: 5 };
    watch(rearing(0));

    const known = watch(rearing(8));

    expect(wayOutOf(known, elsewhere)).toBeNull();
    expect(wayOutOf(known, SELF)).not.toBeNull();
  });
});
