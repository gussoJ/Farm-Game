// The knacks of agility and strength (docs/SKILLS.md, section 3), for either seat and never for the partner. Each test names the rule its knack bends.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { EMPTY_TREE, type KnackId, type RankId, type Tree } from "./skills";
import { type Farm, type GameEvent, type Player, seatFarm, type Slot, type World } from "./state";
import { aBeetle, aSlug, aSpitter, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BEETLE, FINISH, PLAYER_SPEED, ROLL, SPRINT_SPEED, STAMINA, TICK_HZ } from "./tuning";

const tree = (knacks: Tree["knacks"], ranks: Partial<Record<RankId, number>> = {}): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });
/** The farm's trees with these knacks in one seat, and none in the other. */
const knacked = (slot: Slot, ...knacks: KnackId[]): Pick<Farm, "skills"> => ({ skills: slot === 0 ? [tree(knacks), EMPTY_TREE] : [EMPTY_TREE, tree(knacks)] });
const FAR = { x: 11, z: 11 };
const OPEN = { x: 0, z: -2.5 };
/** One seat's player as told, and the partner out of the way, in a night that brings nobody. */
const nightFor = (slot: Slot, player: Partial<Player>, farm: Partial<Farm>): World =>
  testWorld({ farm: { ...QUIET_NIGHT, ...farm }, ...(slot === 0 ? { one: player, two: FAR } : { one: FAR, two: player }) });
const all = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is GameEvent & { readonly type: T } => event.type === type);

describe.each<Slot>([0, 1])("in seat %i", (slot) => {
  const partner: Slot = slot === 0 ? 1 : 0;
  const own = (world: World): Player => playerIn(world, slot);

  describe("Run and gun, where a shot ends a sprint", () => {
    /** A second of running east with the trigger held. */
    function runAndShoot(trees: Pick<Farm, "skills">, tool: "shooter" | "crossbow") {
      const weapons = { crossbow: 1, mortar: 0, blunderbuss: 0 };
      const start = nightFor(slot, { x: -6, z: -4, angle: -Math.PI / 2, tool, sprinting: true, input: { x: 1, z: 0 }, velocity: { x: SPRINT_SPEED, z: 0 } }, { weapons, ...trees });
      const after = run(applyAction(start, slot, { type: "shoot", down: true }), 1);
      return { meters: own(after).x + 6, spent: STAMINA.max - own(after).stamina, shots: all(after, "shot").length };
    }

    test("the Seed Shooter fires at its full rhythm while the sprint goes on, and the sprint costs what it always does", () => {
      const { meters, spent, shots } = runAndShoot(knacked(slot, "runAndGun"), "shooter");

      expect(meters).toBeCloseTo(SPRINT_SPEED, 9);
      expect(spent).toBeCloseTo(STAMINA.sprint, 9);
      expect(shots).toBe(runAndShoot(knacked(partner, "runAndGun"), "shooter").shots);
      expect(shots).toBeGreaterThan(2);
    });

    test("no other weapon does, and neither does the partner's shooter", () => {
      for (const { meters } of [runAndShoot(knacked(slot, "runAndGun"), "crossbow"), runAndShoot(knacked(partner, "runAndGun"), "shooter")]) {
        expect(meters).toBeLessThan(PLAYER_SPEED + 0.2);
      }
    });
  });

  describe("Flow, where every dodge costs stamina and the doubled shot is only a shot", () => {
    const EMPOWERED = { ...OPEN, empowered: 1.5, stamina: 10, rest: 3 };
    const dodge = { type: "roll", x: 1, z: 0, seq: 1 } as const;

    test("a dodge with the doubled shot in hand costs nothing and uses the shot up, and the one after it costs what it always does", () => {
      const free = applyAction(nightFor(slot, EMPOWERED, knacked(slot, "flow")), slot, dodge);
      const next = applyAction(run(free, 1), slot, { ...dodge, x: -1, seq: 2 });

      expect(own(free)).toMatchObject({ roll: 1, stamina: 10, rest: 3, empowered: 0 });
      expect(own(next)).toMatchObject({ roll: 1, stamina: own(run(free, 1)).stamina - ROLL.cost });
    });

    test("without a doubled shot in hand it is a dodge like any other, and so it is without the knack", () => {
      const paid = applyAction(nightFor(slot, { ...EMPOWERED, empowered: 0, stamina: 50 }, knacked(slot, "flow")), slot, dodge);
      const tired = applyAction(nightFor(slot, EMPOWERED, knacked(partner, "flow")), slot, dodge);

      expect(own(paid)).toMatchObject({ roll: 1, stamina: 50 - ROLL.cost, rest: STAMINA.rest });
      expect(own(tired)).toMatchObject({ roll: 0, stamina: 10, empowered: 1.5 });
    });

    test("a dodge that arrives late, and is played from when it began, uses the shot up too", () => {
      const walking = run(applyAction(nightFor(slot, { ...OPEN, stamina: 10 }, knacked(slot, "flow")), slot, { type: "move", x: 1, z: 0, seq: 1 }), 0.3);
      const armed = { ...walking, players: walking.players.map((each) => (each.slot === slot ? { ...each, empowered: 1 } : each)) };

      const late = applyAction(armed, slot, { ...dodge, seq: 2, after: own(armed).moveTicks - 2 });

      expect(own(late)).toMatchObject({ roll: 3, empowered: 0 });
      expect(own(late).stamina).toBeGreaterThanOrEqual(own(walking).stamina);
    });
  });

  describe("Sweep, where a finishing blow needs E and standing still", () => {
    /** A dodge east past whatever is on the farm, from OPEN to 3.9 m on. */
    const dodgePast = (trees: Pick<Farm, "skills">, farm: Partial<Farm>, player: Partial<Player> = {}) => {
      const start = nightFor(slot, { ...OPEN, hp: 60, stamina: 60, ...player }, { weapons: { crossbow: 1, mortar: 0, blunderbuss: 0 }, ...trees, ...farm });
      return { start, after: run(applyAction(start, slot, { type: "roll", x: 1, z: 0, seq: 1 }), ROLL.ticks / TICK_HZ) };
    };
    const kicks = (world: World) => all(world, "finish").map(({ slot: by, id }) => [by, id]);
    /** The last is 1.9 m off the dodge's way, and the first where only its end gets to. */
    const stunned = [aSlug({ id: 1, x: 3.9, z: -4, staggered: 1 }), aSlug({ id: 2, x: 2, z: -0.9, staggered: 1 }), aSlug({ id: 3, x: 2, z: -0.6, staggered: 1 })];

    test("a dodge kicks every stunned pest it passes in reach of the boot, once each, with all that a kick gives", () => {
      const { start, after } = dodgePast(knacked(slot, "sweep"), { slugs: stunned, spitters: [aSpitter({ x: 0.5, z: -3.5, staggered: 1 })] });
      const seated = (world: World) => seatFarm(world.farm, slot);

      expect(kicks(after)).toEqual([[slot, 5], [slot, 2], [slot, 1]]);
      expect(after.farm.slugs.map(({ id }) => id)).toEqual([3]);
      expect(after.farm.spitters).toEqual([]);
      expect(own(after)).toMatchObject({ hp: 60 + 3 * FINISH.hp, stamina: Math.min(STAMINA.max, 60 - ROLL.cost + 3 * FINISH.stamina) });
      expect(seated(after).byproducts.carrot - seated(start).byproducts.carrot).toBe(3 * FINISH.ammo);
      expect(playerIn(after, partner)).toMatchObject({ hp: 100, stamina: 100 });
    });

    test("a beetle on its back is kicked once, and gets up if that was not enough", () => {
      const beetles = [aBeetle({ x: 2, z: -3.5, hp: 200, maxHp: 200, act: "flipped" })];

      const { after } = dodgePast(knacked(slot, "sweep"), { beetles });

      expect(kicks(after)).toEqual([[slot, 4]]);
      expect(after.farm.beetles[0]?.hp).toBe(200 - BEETLE.finishDamage);
    });

    test("not without the knack or in the partner's seat, not a pest on its feet, and not in a walk or a spring stock's throw", () => {
      const slugs = [aSlug({ id: 1, x: 2, z: -3.5, staggered: 2 })];
      const walking = run(applyAction(nightFor(slot, OPEN, { ...knacked(slot, "sweep"), slugs }), slot, { type: "move", x: 1, z: 0, seq: 1 }), 0.5);
      const flung = run(nightFor(slot, { ...OPEN, roll: 1, thrown: true, input: { x: 1, z: 0 } }, { ...knacked(slot, "sweep"), slugs }), 0.5);

      expect(kicks(dodgePast(knacked(partner, "sweep"), { slugs }).after)).toEqual([]);
      expect(kicks(dodgePast(knacked(slot, "sweep"), { slugs: [aSlug({ x: 2, z: -3.5 })] }).after)).toEqual([]);
      expect([...kicks(walking), ...kicks(flung)]).toEqual([]);
    });
  });
});
