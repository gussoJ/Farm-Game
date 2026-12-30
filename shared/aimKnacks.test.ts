// What the four knacks of aim do on the farm (docs/SKILLS.md, section 3), for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { stepCombat } from "./combat";
import { EMPTY_TREE, type KnackId } from "./skills";
import { type Farm, type GameEvent, NO_OUTFIT, type Player, type Slot, type Slug, type World } from "./state";
import { aSlug, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BLUEPRINT_EFFECTS, ROLL, SHOOTER, SKILLS, TICK_HZ, WEAK_DAMAGE } from "./tuning";

const SEATS: readonly Slot[] = [0, 1];
const AMMO = { carrot: 50, tomato: 50, pumpkin: 50, mushroom: 0 } as const;
const HERE = { x: 0, z: -5, angle: 0 } as const;
const FAR = { x: 11, z: 11 } as const;

/** The farm's trees with this knack in one seat, and nothing in the other. */
const knowing = (slot: Slot, knack: KnackId): Pick<Farm, "skills"> => {
  const tree = { ...EMPTY_TREE, knacks: [knack] };
  return { skills: slot === 0 ? [tree, EMPTY_TREE] : [EMPTY_TREE, tree] };
};
/** A quiet night with every weapon at `level`: one seat's player as told, and the partner out of the way. */
const nightFor = (slot: Slot, player: Partial<Player>, farm: Partial<Farm>, level = 1): World => {
  const armed = { ...QUIET_NIGHT, weapons: { crossbow: level, mortar: level, blunderbuss: level }, byproducts: AMMO, ...farm };
  const own = { ...HERE, ...player };
  return testWorld({ farm: armed, ...(slot === 0 ? { one: own, two: FAR } : { one: FAR, two: own }) });
};
const ofType = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);
const tap = (world: World, slot: Slot) => applyAction(applyAction(world, slot, { type: "shoot", down: true }), slot, { type: "shoot", down: false });

/** Only the fight goes on: shots fly and marks run out, while pests stand where they are. */
function fight(start: World, seconds: number): World {
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) {
    const fought = stepCombat(now, 1 / TICK_HZ);
    now = { ...fought, farm: { ...fought.farm, secondsLeft: fought.farm.secondsLeft - 1 / TICK_HZ } };
  }
  return now;
}

describe.each(SEATS)("in seat %i", (slot) => {
  const partner: Slot = slot === 0 ? 1 : 0;

  describe("Tumble load bends: the wait between shots runs on through a dodge", () => {
    /** Ticks from the first shot of a held trigger to the second, when a dodge begins with that first shot. */
    function ticksBetween(tool: "crossbow" | "mortar" | "blunderbuss", skills: Pick<Farm, "skills">, thrown = false): number {
      let world = applyAction(nightFor(slot, { tool }, skills), slot, { type: "shoot", down: true });
      world = run(world, 1 / TICK_HZ);
      world = thrown
        ? { ...world, players: world.players.map((each) => (each.slot === slot ? { ...each, roll: 1, thrown: true, input: { x: -1, z: 0 } } : each)) }
        : applyAction(world, slot, { type: "roll", x: 0, z: 1, seq: 1 });
      for (let tick = 1; tick < 100; tick += 1) {
        world = run(world, 1 / TICK_HZ);
        if (ofType(world, "shot").length === 2) return tick;
      }
      return Infinity;
    }

    test.each(["mortar", "blunderbuss", "crossbow"] as const)("a %s still being loaded is ready on the tick the dodge ends", (tool) => {
      expect(ticksBetween(tool, knowing(slot, "tumbleLoad"))).toBe(ROLL.ticks);
    });

    test("without it, or with only the partner knowing it, the wait goes on after the dodge", () => {
      expect(ticksBetween("mortar", {} as Pick<Farm, "skills">)).toBe(28);
      expect(ticksBetween("mortar", knowing(partner, "tumbleLoad"))).toBe(28);
    });

    test("a spring stock's throw is no dodge and loads nothing", () => {
      expect(ticksBetween("mortar", knowing(slot, "tumbleLoad"), true)).toBe(28);
    });
  });

  describe("Spotter bends: only the marker blueprint marks a pest for the partner", () => {
    const marker = { outfit: { ...NO_OUTFIT, blueprints: ["marker"], fitted: { ...NO_OUTFIT.fitted, shooter: "marker" } } } as const;
    /** A tough slug three meters off, flat after its lunge, and both players beside each other with the Seed Shooter. */
    const flat = (farm: Partial<Farm>, act: Slug["act"] = "recover") => {
      const world = nightFor(slot, { tool: "shooter" }, { slugs: [aSlug({ x: 3, z: HERE.z, hp: 500, maxHp: 500, act })], ...farm });
      return { ...world, players: world.players.map((each) => (each.slot === slot ? each : { ...each, ...HERE, z: HERE.z + 0.01, tool: "shooter" as const })) };
    };
    const shotBy = (world: World, who: Slot) => fight(tap({ ...world, events: [] }, who), 0.4);
    const damageBy = (world: World, who: Slot) => ofType(shotBy(world, who), "hit")[0]?.damage;
    const WEAK_SEED = SHOOTER.damage * WEAK_DAMAGE;

    test("a hit on a weak point marks it for 4 s, says so once, and only the partner's shots do a fifth more", () => {
      const marked = shotBy(flat(knowing(slot, "spotter")), slot);

      expect(ofType(marked, "tagged")).toEqual([expect.objectContaining({ enemy: "slug", id: 1, by: slot, seconds: 4 })]);
      expect(ofType(shotBy(marked, slot), "tagged")).toEqual([]);
      expect(damageBy(marked, partner)).toBeCloseTo(WEAK_SEED * 1.2, 9);
      expect(damageBy(marked, slot)).toBe(WEAK_SEED);
      expect(damageBy(fight(marked, 4), partner)).toBe(WEAK_SEED);
    });

    test("a hit anywhere else marks nothing, and neither does the partner's on a weak point", () => {
      expect(ofType(shotBy(flat(knowing(slot, "spotter"), "crawl"), slot), "tagged")).toEqual([]);
      expect(ofType(shotBy(flat(knowing(slot, "spotter")), partner), "tagged")).toEqual([]);
    });

    test("with the marker blueprint too it is one mark: a second hit starts it again and never adds a share", () => {
      const both = flat({ ...knowing(slot, "spotter"), ...(slot === 0 ? marker : {}), ...(slot === 1 ? { second: { ...testWorld().farm.second, ...marker } } : {}) });
      const once = shotBy(both, slot);
      const twice = shotBy(fight(once, 2), slot);

      expect(damageBy(twice, partner)).toBeCloseTo(WEAK_SEED * 1.2, 9);
      // Four seconds from the first hit its mark is over, and the second's is not.
      expect(damageBy(fight(twice, 2), partner)).toBeCloseTo(WEAK_SEED * 1.2, 9);
    });
  });
});

test("Spotter's mark and the marker's are the same mark, so their numbers are the same", () => {
  expect([SKILLS.knacks.spotter.seconds, SKILLS.knacks.spotter.share]).toEqual([BLUEPRINT_EFFECTS.markerSeconds, BLUEPRINT_EFFECTS.markerShare]);
});
