// What each rank of docs/SKILLS.md, section 2, does on the farm, for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { isSafe } from "./movement";
import { hurtPlayers } from "./past";
import { EMPTY_TREE, type RankId, type Tree } from "./skills";
import type { Farm, GameEvent, Player, Slot, World } from "./state";
import { aSlug, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROSSBOW, PERFECT, PLAYER_RADIUS, POISE, ROLL, SHOOTER, STAMINA, TICK_HZ, WEAK_DAMAGE } from "./tuning";

const SEATS: readonly Slot[] = [0, 1];
const tree = (ranks: Partial<Record<RankId, number>>): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks: [] });
/** The farm's trees with these ranks in one seat, and none in the other. */
const skilled = (slot: Slot, ranks: Partial<Record<RankId, number>>): Pick<Farm, "skills"> => ({ skills: slot === 0 ? [tree(ranks), EMPTY_TREE] : [EMPTY_TREE, tree(ranks)] });
const FAR = { x: 11, z: 11 };
/** One seat's player as told, and the partner out of the way. */
const worldFor = (slot: Slot, player: Partial<Player>, farm: Partial<Farm>): World => testWorld({ farm, ...(slot === 0 ? { one: player, two: FAR } : { one: FAR, two: player }) });
const first = <T extends GameEvent["type"]>(world: World, type: T) => world.events.find((event): event is GameEvent & { readonly type: T } => event.type === type);

describe.each(SEATS)("in seat %i", (slot) => {
  const partner: Slot = slot === 0 ? 1 : 0;

  /** The first hit on a tough slug three meters off, by this seat with this weapon. */
  function hitWith(tool: "shooter" | "crossbow", trees: Pick<Farm, "skills">, act: "crawl" | "recover") {
    const slugs = [aSlug({ x: 3, z: -5, hp: 500, maxHp: 500, act })];
    const world = worldFor(slot, { x: 0, z: -5, angle: 0, tool }, { ...QUIET_NIGHT, weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 }, ...trees, slugs });
    const after = run(applyAction(world, slot, { type: "shoot", down: true }), 0.4);
    return { hit: first(after, "hit"), staggers: first(after, "staggered") !== undefined };
  }

  test("Heavy hand's shots take more poise, a seed's too, and one bolt still never staggers a healthy slug", () => {
    const strong = skilled(slot, { heavyHand: 4 });

    expect(hitWith("crossbow", strong, "crawl").hit?.poise).toBeCloseTo(11.88, 9);
    expect(hitWith("crossbow", strong, "crawl").hit?.poise).toBeLessThan(POISE.most.slug);
    expect(hitWith("crossbow", strong, "crawl").staggers).toBe(false);
    expect(hitWith("shooter", strong, "crawl").hit?.poise).toBeCloseTo(SHOOTER.poise * 1.32, 9);
    expect(hitWith("crossbow", skilled(partner, { heavyHand: 4 }), "crawl").hit?.poise).toBe(CROSSBOW.poise);
  });

  test("Keen eye does more on a weak point, and nothing more anywhere else", () => {
    const keen = skilled(slot, { keenEye: 4 });
    const { damage } = CROSSBOW.levels[0];

    expect(hitWith("crossbow", keen, "recover").hit).toMatchObject({ weak: true, damage: damage * 2.4 });
    expect(hitWith("crossbow", keen, "crawl").hit).toMatchObject({ weak: false, damage });
    expect(hitWith("crossbow", skilled(partner, { keenEye: 4 }), "recover").hit?.damage).toBe(damage * WEAK_DAMAGE);
  });

  const OPEN = { x: 0, z: -2.5 };
  const own = (world: World) => playerIn(world, slot);

  test("Wind fills the bar to 120, which is three dodges and never four", () => {
    const rested = run(worldFor(slot, OPEN, skilled(slot, { wind: 4 })), 1);
    expect(own(rested).stamina).toBe(120);
    expect(own(run(worldFor(slot, OPEN, skilled(partner, { wind: 4 })), 1)).stamina).toBe(100);

    let world = rested;
    let seq = 0;
    for (; seq < 4; seq += 1) world = run(applyAction(world, slot, { type: "roll", x: seq % 2 === 0 ? 1 : -1, z: 0, seq: seq + 1 }), ROLL.ticks / TICK_HZ);
    expect(world.events.filter(({ type }) => type === "rolled")).toHaveLength(3);
  });

  test("Spring's dodge goes 4.5 m, and its safe ticks and its cost are as ever", () => {
    const start = applyAction(worldFor(slot, OPEN, skilled(slot, { spring: 4 })), slot, { type: "roll", x: 1, z: 0, seq: 1 });
    const after = run(start, 1);

    expect(own(start).stamina).toBe(STAMINA.max - ROLL.cost);
    expect(own(after).x - OPEN.x).toBeCloseTo(4.5, 9);
    const safe = Array.from({ length: ROLL.ticks }, (_, tick) => isSafe(own(run(start, (tick + 1) / TICK_HZ))));
    expect(safe).toEqual([true, true, true, true, true, true, false, false, false, false]);
  });

  test("Spring's longer dodge also escapes, and is perfect, from as far as it carries the player", () => {
    // Three ticks in, a plain dodge has gone 1.78 m and this one 2.05: the attack ends 1.9 m from the player.
    const attack = (skills: Pick<Farm, "skills">) => {
      const start = worldFor(slot, { ...OPEN, roll: 4, input: { x: 1, z: 0 } }, { ...QUIET_NIGHT, ...skills });
      return hurtPlayers(start, [{ x: OPEN.x - PLAYER_RADIUS - 0.5 - 1.9, z: OPEN.z, radius: 0.5, damage: 10, by: 9, angle: 0 }]).events.map(({ type }) => type);
    };

    expect(attack(skilled(slot, { spring: 4 }))).toEqual(["perfectDodge"]);
    expect(attack(skilled(partner, { spring: 4 }))).toEqual([]);
  });

  test("Stride's sprint costs 10 stamina a second at night, not 16", () => {
    const sprinted = (skills: Pick<Farm, "skills">) => own(run(applyAction(worldFor(slot, OPEN, { ...QUIET_NIGHT, ...skills }), slot, { type: "move", x: 1, z: 0, seq: 1, sprint: true }), 1)).stamina;

    expect(sprinted(skilled(slot, { stride: 4 }))).toBeCloseTo(90, 9);
    expect(sprinted(skilled(partner, { stride: 4 }))).toBeCloseTo(84, 9);
  });

  test("Steady keeps the doubled shot of a perfect dodge for 4 seconds, and Wind lets that dodge fill the bar to 120", () => {
    const dodging = { ...OPEN, roll: 2, stamina: 110, input: { x: 1, z: 0 } } as const;
    const dodged = (ranks: Partial<Record<RankId, number>>, whose: Slot) => own(hurtPlayers(worldFor(slot, dodging, { ...QUIET_NIGHT, ...skilled(whose, ranks) }), [{ ...OPEN, radius: 1, damage: 10, by: 9, angle: 0 }]));

    expect(dodged({ steady: 4, wind: 4 }, slot)).toMatchObject({ empowered: 4, stamina: 120 });
    expect(dodged({ steady: 4 }, partner).empowered).toBe(PERFECT.seconds);
  });
});
