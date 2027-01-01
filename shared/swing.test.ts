import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { stepCombat } from "./combat";
import { parseClientMessage } from "./protocol";
import { type Farm, NO_CROPS, type Player, type World } from "./state";
import { aBeetle, aCrow, aSlug, aSpitter, playerIn, QUIET_NIGHT, testWorld } from "./testWorld";
import { PERFECT, POISE, SLUG, STEALING, TICK_HZ, WEAK_DAMAGE, WOBBLER } from "./tuning";
import { ammoFor, gunOf, recoilOf } from "./weapons";

const TICK = 1 / TICK_HZ;
const HERE = { x: 0, z: -2.5, angle: 0 } as const;
const at = (meters: number, turn = 0) => ({ x: HERE.x + Math.cos(turn) * meters, z: HERE.z + Math.sin(turn) * meters });
const owns = (wobbler: number): Farm["weapons"] => ({ crossbow: 0, mortar: 0, blunderbuss: 0, wobbler });
/** Player one with the toy in hand, facing right, the button held. Neither player has any ammunition. */
const armed = (farm: Partial<Farm>, level = 1, one: Partial<Player> = {}): World =>
  testWorld({ farm: { ...QUIET_NIGHT, weapons: owns(level), byproducts: NO_CROPS, ...farm }, one: { ...HERE, tool: "wobbler", firing: true, ...one }, two: { x: -11, z: 11 } });
const steps = (world: World, ticks: number): World => Array.from({ length: ticks }).reduce<World>((now) => stepCombat(now, TICK), world);
const of = (world: World, type: string) => world.events.filter((event) => event.type === type);
const hurt = ({ farm }: World, id: number): number => SLUG.hp - (farm.slugs.find((each) => each.id === id)?.hp ?? 0);

describe("a swing", () => {
  test("hits everything within two meters and a quarter turn at once, and nothing flies", () => {
    const inside = [aSlug({ id: 1, ...at(1.9) }), aSlug({ id: 2, ...at(1.2, 0.7) }), aSlug({ id: 3, ...at(0.4, -0.7) })];
    const outside = [aSlug({ id: 4, ...at(2.1) }), aSlug({ id: 5, ...at(1.2, 0.9) }), aSlug({ id: 6, ...at(1, Math.PI) })];

    const after = steps(armed({ slugs: [...inside, ...outside] }), 1);

    expect([1, 2, 3, 4, 5, 6].map((id) => hurt(after, id))).toEqual([10, 10, 10, 0, 0, 0]);
    expect(after.events[0]).toEqual({ type: "swung", slot: 0, x: HERE.x, z: HERE.z, angle: 0 });
    expect(of(after, "hit")).toHaveLength(3);
    expect(of(after, "shot")).toEqual([]);
    expect(after.shots).toEqual([]);
  });

  test.each([[1, 10, 9], [2, 13, 9], [3, 16, 8]] as const)("at level %i takes %i health, and the next comes %i ticks later", (level, damage, wait) => {
    const world = armed({ slugs: [aSlug({ ...at(1) })] }, level);

    expect(hurt(steps(world, 1), 1)).toBe(damage);
    expect(of(steps(world, wait), "swung")).toHaveLength(1);
    expect(of(steps(world, wait + 1), "swung")).toHaveLength(2);
  });

  test("one never staggers a healthy slug, the second always does", () => {
    const world = armed({ slugs: [aSlug({ ...at(1) })] }, 3);

    expect(WOBBLER.poise).toBeLessThan(POISE.most.slug);
    expect(of(steps(world, 1), "staggered")).toEqual([]);
    expect(of(steps(world, 9), "staggered")).toHaveLength(1);
  });

  test("shoves what it hits 0.6 m straight away from whoever swung", () => {
    const { farm } = steps(armed({ slugs: [aSlug({ ...at(1, 0.6) })] }), 1);
    const [slug] = farm.slugs;

    expect(Math.hypot((slug?.x ?? 0) - HERE.x, (slug?.z ?? 0) - HERE.z)).toBeCloseTo(1 + WOBBLER.shove);
    expect(Math.atan2((slug?.z ?? 0) - HERE.z, (slug?.x ?? 0) - HERE.x)).toBeCloseTo(0.6);
  });

  test("throws a thief off its crop as far as every weapon does, and its meal starts over", () => {
    const { farm, events } = steps(armed({ slugs: [aSlug({ ...at(1), act: "eat", meal: 3 })] }), 1);

    expect((farm.slugs[0]?.x ?? 0) - HERE.x).toBeCloseTo(1 + STEALING.knock);
    expect(farm.slugs[0]?.meal).toBe(0);
    expect(events.some(({ type }) => type === "interrupted")).toBe(false);
  });

  test("breaks off no windup: every swing is taken inside the danger", () => {
    expect(steps(armed({ slugs: [aSlug({ ...at(1), act: "windup" })] }), 1).farm.slugs[0]?.act).toBe("windup");
  });

  test.each(["arrive", "circle", "mark", "peck", "carry", "flee"] as const)("meets no crow that is not diving: %s", (act) => {
    const after = steps(armed({ crows: [aCrow({ ...at(1), act, height: 1 })] }), 1);

    expect(of(after, "swung")).toHaveLength(1);
    expect([...of(after, "hit"), ...of(after, "killed")]).toEqual([]);
  });

  test("knocks a diving crow out of the air", () => {
    expect(of(steps(armed({ crows: [aCrow({ ...at(1), act: "dive", height: 1 })] }), 1), "killed")).toHaveLength(1);
  });

  test("gets nothing through a beetle's armor, and does double in its back", () => {
    const front = steps(armed({ beetles: [aBeetle({ ...at(1.5), angle: Math.PI })] }), 1);
    const back = steps(armed({ beetles: [aBeetle({ ...at(1.5), angle: 0 })] }), 1);

    expect(of(front, "hit")[0]).toMatchObject({ damage: 0, poise: 0, armored: true });
    expect(of(back, "hit")[0]).toMatchObject({ damage: 10 * WEAK_DAMAGE, weak: true });
  });

  test("hits a spitter like anything else", () => {
    expect(of(steps(armed({ spitters: [aSpitter({ ...at(1.5) })] }), 1), "hit")[0]).toMatchObject({ enemy: "spitter", damage: 10, poise: 6 });
  });

  test("is judged against where the player saw everyone, not where they have got to", () => {
    const seen = { id: 1, ...at(1.5) };
    const passed = { ...armed({ slugs: [aSlug({ ...at(3) })] }, 1, { lag: 2, lagWanted: 2 }), past: [0, 1, 2].map(() => ({ enemies: [seen], hazards: [] })) };
    const never = { ...passed, past: [0, 1, 2].map(() => ({ enemies: [{ ...seen, ...at(3) }], hazards: [] })) };

    expect(hurt(steps(passed, 1), 1)).toBe(10);
    expect(hurt(steps(never, 1), 1)).toBe(0);
  });

  test("does twice as much right after a perfect dodge, once", () => {
    const after = steps(armed({ slugs: [aSlug({ ...at(1) })] }, 1, { empowered: 1 }), 1);

    expect(hurt(after, 1)).toBe(10 * PERFECT.power);
    expect(playerIn(after, 0).empowered).toBe(0);
  });

  test("waits for the end of a dodge", () => {
    expect(of(steps(armed({}, 1, { roll: 3 }), 1), "swung")).toEqual([]);
  });

  test("moves its swinger nowhere", () => {
    expect(playerIn(steps(armed({}), 1), 0).knock).toEqual({ x: 0, z: 0 });
    expect(recoilOf(armed({}).farm, "wobbler")).toBe(0);
  });
});

describe("having one", () => {
  test("is needed to hold it, and it is the finder's alone", () => {
    const start = testWorld({ farm: { ...QUIET_NIGHT, weapons: owns(1), second: { ...testWorld().farm.second } } });

    expect(playerIn(applyAction(start, 0, { type: "tool", tool: "wobbler" }), 0).tool).toBe("wobbler");
    expect(applyAction(start, 1, { type: "tool", tool: "wobbler" })).toBe(start);
    expect(gunOf("wobbler", testWorld().farm)).toBeNull();
  });

  test("takes no ammunition, and swinging spends none", () => {
    const after = steps(armed({}), 3);

    expect(ammoFor("wobbler", NO_CROPS)).toBe(Infinity);
    expect(playerIn(after, 0).tool).toBe("wobbler");
    expect(after.farm.byproducts).toBe(NO_CROPS);
    expect(of(after, "empty")).toEqual([]);
  });

  test("a client may ask for it by name", () => {
    expect(parseClientMessage(JSON.stringify({ type: "tool", tool: "wobbler" }))).toEqual({ type: "tool", tool: "wobbler" });
  });
});
