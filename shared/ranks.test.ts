// What each rank of docs/SKILLS.md, section 2, does on the farm, for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { EMPTY_TREE, type RankId, type Tree } from "./skills";
import type { Farm, GameEvent, Player, Slot, World } from "./state";
import { aSlug, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROSSBOW, POISE, SHOOTER, WEAK_DAMAGE } from "./tuning";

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
});
