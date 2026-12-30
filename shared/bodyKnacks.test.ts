// The knacks of agility and strength (docs/SKILLS.md, section 3), for either seat and never for the partner. Each test names the rule its knack bends.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { EMPTY_TREE, type KnackId, KNACKS, type RankId, type Tree } from "./skills";
import { hurtPlayers } from "./past";
import { type Farm, type GameEvent, newFarm, NO_OUTFIT, type Player, seatFarm, type Slot, type World } from "./state";
import { aBeetle, aSlug, aSpitter, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BEETLE, FINISH, GEAR_EFFECTS, HEAVY_WALK, PLAYER_SPEED, REVIVE_SECONDS, REVIVED_HP, ROLL, SPRINT_SPEED, STAMINA, TICK_HZ } from "./tuning";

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

  describe("Lend a hand, where getting a partner up takes REVIVE_SECONDS and leaves them as easy to hurt as anyone", () => {
    const medic = { ...NO_OUTFIT, worn: { boots: null, belt: "medic" as const } };
    const belted = slot === 0 ? { outfit: medic } : { outfit: NO_OUTFIT, second: { ...newFarm(1).second, outfit: medic } };
    /** This seat's player holds E beside the partner, who is down. The world on the tick the partner is up, and the ticks it took. */
    function help(farm: Partial<Farm>) {
      const down = nightFor(slot, OPEN, farm);
      let world = applyAction({ ...down, players: down.players.map((each) => (each.slot === partner ? { ...each, ...OPEN, hp: 0 } : each)) }, slot, { type: "interact", down: true, tile: null, dish: null });
      let ticks = 0;
      while (playerIn(world, partner).hp === 0 && ticks < 100) {
        world = run(world, 1 / TICK_HZ);
        ticks += 1;
      }
      return { world, ticks, up: playerIn(world, partner) };
    }
    /** A slug's lunge lands on the partner. */
    const strike = (world: World): number => playerIn(hurtPlayers(world, [{ ...playerIn(world, partner), radius: 1, damage: 10, by: 9, angle: 0 }]), partner).hp;

    test("a partner is up in seven tenths of the time, and for a second nothing can hurt them", () => {
      const { world, ticks, up } = help(knacked(slot, "lendAHand"));

      expect(ticks).toBe(REVIVE_SECONDS * 0.7 * TICK_HZ);
      expect(up.hp).toBe(REVIVED_HP);
      expect(strike(run(world, 0.95))).toBe(REVIVED_HP);
      expect(strike(run(world, 1))).toBe(REVIVED_HP - 10);
    });

    test("with the medic belt the belt's shorter time counts, and its health and the knack's second both do", () => {
      const { world, ticks, up } = help({ ...knacked(slot, "lendAHand"), ...belted });

      expect(ticks).toBe(GEAR_EFFECTS.medic.seconds * TICK_HZ);
      expect(up.hp).toBe(REVIVED_HP + GEAR_EFFECTS.medic.extraHp);
      expect(strike(run(world, 0.95))).toBe(up.hp);
    });

    test("it is the helper's knack, not that of whoever is down", () => {
      const { world, ticks } = help(knacked(partner, "lendAHand"));

      expect(ticks).toBe(REVIVE_SECONDS * TICK_HZ);
      expect(strike(world)).toBe(REVIVED_HP - 10);
    });
  });

  describe("Strong back, where the mortar and the blunderbuss slow the walk by HEAVY_WALK", () => {
    const light = { ...NO_OUTFIT, worn: { boots: "light" as const, belt: null } };
    /** With ammunition, or an empty weapon would be changed for the Seed Shooter. */
    const armed = { weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: { carrot: 9, tomato: 9, pumpkin: 9, mushroom: 0 } };
    const booted = slot === 0 ? { outfit: light } : { outfit: NO_OUTFIT, second: { ...armed, bigCan: 0, outfit: light } };
    /** Meters a second this seat's player goes east with this in hand. */
    const pace = (farm: Partial<Farm>, tool: Player["tool"], sprinting = false): number => {
      const start = nightFor(slot, { x: -6, z: -4, tool, sprinting, input: { x: 1, z: 0 } }, { ...armed, ...farm });
      const after = own(run(start, 0.5));
      expect(after.tool).toBe(tool);
      return after.velocity.x;
    };

    test("the walk and the sprint go on at full speed with either, and no faster than with empty hands", () => {
      for (const tool of ["mortar", "blunderbuss", "seeds"] as const) {
        expect(pace(knacked(slot, "strongBack"), tool)).toBeCloseTo(PLAYER_SPEED, 9);
        expect(pace(knacked(slot, "strongBack"), tool, true)).toBeCloseTo(SPRINT_SPEED, 9);
      }
      expect(pace(knacked(partner, "strongBack"), "mortar")).toBeCloseTo(PLAYER_SPEED * HEAVY_WALK, 9);
    });

    test("light boots multiply it, to 5.18 m/s, and with every knack there is nobody runs faster than those boots make anyone", () => {
      expect(pace({ ...knacked(slot, "strongBack"), ...booted }, "mortar")).toBeCloseTo(5.18, 2);
      expect(pace({ ...knacked(slot, ...KNACKS), ...booted }, "mortar", true)).toBeCloseTo(SPRINT_SPEED * GEAR_EFFECTS.lightSpeed, 9);
    });
  });
});
