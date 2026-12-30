// What the four knacks of aim do on the farm (docs/SKILLS.md, section 3), for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { EMPTY_TREE, type KnackId } from "./skills";
import type { Farm, GameEvent, Player, Slot, World } from "./state";
import { QUIET_NIGHT, run, testWorld } from "./testWorld";
import { ROLL, TICK_HZ } from "./tuning";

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
});
