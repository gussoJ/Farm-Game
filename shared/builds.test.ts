// What leaning, devotion and hybrids give and cost: docs/SKILLS.md, sections 4 and 5, row by row, for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { stepCombat } from "./combat";
import { squareAt, squareCenter } from "./field";
import { hurtPlayers } from "./past";
import { type Body, bodyOf, EMPTY_TREE, isHeavy, type Tree } from "./skills";
import { type Farm, type GameEvent, newFarm, NO_OUTFIT, type Player, type Slot, type Slug, type Weapon, type World } from "./state";
import { aBeetle, aSlug, aSpitter, aStructure, PLANNED, playerIn, QUIET_NIGHT, run, testWorld, treeIn, treeWith } from "./testWorld";
import { BEETLE, BLUNDERBUSS, CROSSBOW, FINISH, HIT, MORTAR, POISE, ROLL, SHOOTER, SLUG, STAMINA, TICK_HZ, TILE_SIZE, TURRET, WOBBLER } from "./tuning";
import { gunOf } from "./weapons";

const SEATS: readonly Slot[] = [0, 1];
const OPEN = { x: 0, z: -2.5 };
const FAR = { x: 11, z: 11 };
const HOLD = { type: "interact", down: true, tile: null, dish: null } as const;
const LEANING = 8;
const DEVOTED = 14;
const bodyWith = (tree: Tree): Body => bodyOf(NO_OUTFIT, tree);
/** One seat's player as told, and the partner out of the way, in a night that brings nobody. */
const nightFor = (slot: Slot, player: Partial<Player>, farm: Partial<Farm>): World =>
  testWorld({ farm: { ...QUIET_NIGHT, ...farm }, ...(slot === 0 ? { one: player, two: FAR } : { one: FAR, two: player }) });
const all = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is GameEvent & { readonly type: T } => event.type === type);
const ARMED = { weapons: { crossbow: 1, mortar: 1, blunderbuss: 1, wobbler: 1 }, byproducts: { carrot: 50, tomato: 50, pumpkin: 50, mushroom: 0 } } as const;
const tap = (world: World, slot: Slot): World => applyAction(applyAction(world, slot, { type: "shoot", down: true }), slot, { type: "shoot", down: false });
/** Only the fight goes on, so everyone stands where they are but for what a hit does. */
function fight(start: World, seconds: number): World {
  let now = start;
  for (let tick = 0; tick < Math.round(seconds * TICK_HZ); tick += 1) now = stepCombat(now, 1 / TICK_HZ);
  return now;
}

test("weapons have a weight: the Seed Shooter, the crossbow and the Pink Wobbler are light, the mortar and the blunderbuss heavy", () => {
  expect((["shooter", "wobbler", "crossbow", "mortar", "blunderbuss"] as const).filter(isHeavy)).toEqual(["mortar", "blunderbuss"]);
  expect((["seeds", "can", "wall"] as const).some(isHeavy)).toBe(false);
});

describe("what a build does to a body", () => {
  test.each([
    ["Light-footed", { agility: LEANING }, { thrown: 1.25 }],
    ["Dancer", { agility: DEVOTED }, { thrown: 1.5 }],
    ["Sturdy", { strength: LEANING }, { thrown: 0.75, hp: 108 }],
    ["Tank", { strength: DEVOTED }, { thrown: 0.5, hp: 110, regain: STAMINA.regain * 0.85 }],
    ["Sharp", { aim: LEANING }, {}],
    ["Marksman", { aim: DEVOTED }, {}],
    ["Handy", { craft: LEANING }, {}],
    ["Homesteader", { craft: DEVOTED }, {}],
  ] as const)("%s: hits and recoil, health and breath", (_name, points, changed) => {
    const { thrown, hp, regain } = bodyWith(treeWith(points));

    expect({ thrown, hp, regain }).toEqual({ thrown: 1, hp: 100, regain: STAMINA.regain, ...changed });
  });

  test("one point short of a build changes nothing of it", () => {
    for (const branch of ["agility", "strength", "aim", "craft"] as const) {
      expect(bodyWith(treeWith({ [branch]: LEANING - 1 })).thrown).toBe(1);
      expect(bodyWith(treeWith({ [branch]: DEVOTED - 1 }))).toMatchObject({ thrown: bodyWith(treeWith({ [branch]: LEANING })).thrown, regain: STAMINA.regain });
    }
  });

  test("Sturdy's dodge is 0.3 m shorter and Tank's 0.6, and Spring still adds to what is left", () => {
    const dodge = (points: Parameters<typeof treeWith>[0]) => bodyWith(treeWith(points, ["wind", "stride"])).dodge;

    expect(dodge({ strength: LEANING })).toBeCloseTo(3.6, 9);
    expect(dodge({ strength: DEVOTED })).toBeCloseTo(3.3, 9);
    expect(dodge({ strength: DEVOTED, agility: 4 })).toBeCloseTo(3.9, 9);
  });

  test("opposite costs meet: Light-footed and Sturdy is thrown 1.25 times 0.75, Dancer and Tank 0.75", () => {
    expect(bodyWith(treeWith({ agility: LEANING, strength: LEANING })).thrown).toBeCloseTo(0.9375, 9);
    expect(bodyWith(treeWith({ agility: DEVOTED, strength: DEVOTED })).thrown).toBeCloseTo(0.75, 9);
  });

  test("a Runner's mend takes 0.35 s, which neither leaning gives alone", () => {
    expect([{ agility: LEANING, craft: LEANING }, { agility: LEANING }, { craft: LEANING }].map((points) => bodyWith(treeWith(points)).repairSeconds)).toEqual([0.35, 0.5, 0.5]);
  });
});

describe.each(SEATS)("in seat %i", (slot) => {
  const partner: Slot = slot === 0 ? 1 : 0;
  const own = (world: World): Player => playerIn(world, slot);
  const hazard = { ...OPEN, radius: 1, damage: 10, by: 9, angle: 0 };
  /** Meters a hit throws this seat's player, once it has run out. */
  const thrownBy = (trees: Pick<Farm, "skills">, throws?: number) =>
    own(run(hurtPlayers(nightFor(slot, OPEN, trees), [{ ...hazard, ...(throws !== undefined && { throws }) }]), 1)).x - OPEN.x;

  test("Dancer is thrown 1.5 m by a lunge and Tank half a meter, a beetle's charge as much farther or less, and the partner's build does nothing", () => {
    expect(thrownBy(treeIn(slot, treeWith({ agility: DEVOTED })))).toBeCloseTo(HIT.knock * 1.5, 6);
    expect(thrownBy(treeIn(slot, treeWith({ strength: DEVOTED })))).toBeCloseTo(HIT.knock * 0.5, 6);
    expect(thrownBy(treeIn(slot, treeWith({ agility: DEVOTED })), 2)).toBeCloseTo(3, 6);
    expect(thrownBy(treeIn(partner, treeWith({ agility: DEVOTED })))).toBeCloseTo(HIT.knock, 6);
  });

  const stepBack = (tool: Weapon, trees: Pick<Farm, "skills">) => {
    const start = nightFor(slot, { ...OPEN, angle: 0, aimDistance: 5, tool }, { ...ARMED, ...trees });
    return OPEN.x - own(run(applyAction(applyAction(start, slot, { type: "shoot", down: true }), slot, { type: "shoot", down: false }), 1)).x;
  };

  test("the blunderbuss throws a Dancer 2.25 m back and a Tank 0.75, and the partner's build does nothing", () => {
    expect(stepBack("blunderbuss", treeIn(slot, treeWith({ agility: DEVOTED })))).toBeCloseTo(2.25, 6);
    expect(stepBack("blunderbuss", treeIn(slot, treeWith({ strength: DEVOTED })))).toBeCloseTo(0.75, 6);
    expect(stepBack("blunderbuss", treeIn(partner, treeWith({ agility: DEVOTED })))).toBeCloseTo(BLUNDERBUSS.kick, 6);
  });

  test("a Dancer's kick gives its stamina twice, Second wind's too, and never more than a full bar", () => {
    const kicked = (tree: Tree, stamina: number, whose: Slot = slot) =>
      own(applyAction(nightFor(slot, { ...OPEN, stamina }, { ...treeIn(whose, tree), slugs: [aSlug({ ...OPEN, staggered: 1 })] }), slot, HOLD)).stamina;

    expect(kicked(treeWith({ agility: DEVOTED }), 10)).toBe(10 + 2 * FINISH.stamina);
    expect(kicked(treeWith({ agility: DEVOTED, strength: 4 }, ["grit", "heavyHand"]), 10)).toBe(10 + 2 * 37);
    expect(kicked(treeWith({ agility: DEVOTED }), 100)).toBe(120);
    expect(kicked(treeWith({ agility: DEVOTED }), 10, partner)).toBe(10 + FINISH.stamina);
  });

  describe("a Brawler's kick", () => {
    const BRAWLER = treeWith({ agility: LEANING, strength: LEANING });
    const stunned = { id: 1, x: OPEN.x + 1, z: OPEN.z, staggered: 1 };
    const LANDS = { x: stunned.x + 2, z: OPEN.z };
    const kick = (farm: Partial<Farm>, tree: Tree = BRAWLER, whose: Slot = slot) => applyAction(nightFor(slot, OPEN, { ...treeIn(whose, tree), ...farm }), slot, HOLD);
    const poiseOf = (world: World, id: number) => [...world.farm.slugs, ...world.farm.beetles, ...world.farm.spitters].find((each) => each.id === id)?.poise;

    test("throws the pest 2 m, and every pest it lands on loses 6 poise, no health, and no other does", () => {
      const slugs = [aSlug(stunned), aSlug({ ...LANDS, id: 2 }), aSlug({ id: 3, x: LANDS.x, z: LANDS.z + 1.3 })];

      const after = kick({ slugs, spitters: [aSpitter({ ...LANDS, id: 5, z: LANDS.z - 0.8 })] });

      expect(all(after, "killed")).toMatchObject([{ id: 1, to: { x: expect.closeTo(LANDS.x, 6) as number, z: LANDS.z } }]);
      expect([2, 3, 5].map((id) => poiseOf(after, id))).toEqual([POISE.most.slug - 6, undefined, POISE.most.spitter - 6]);
      expect(all(after, "hit")).toMatchObject([{ id: 2, slot, damage: 0, poise: 6 }, { id: 5, slot, damage: 0, poise: 6 }]);
      expect(after.farm.slugs.find(({ id }) => id === 2)).toMatchObject({ hp: SLUG.hp, ...LANDS });
    });

    test("stuns a pest that has no more poise than that, ready for the next kick", () => {
      const after = kick({ slugs: [aSlug(stunned), aSlug({ ...LANDS, id: 2, poise: 6, sinceHit: 0 })] });

      expect(all(after, "staggered")).toMatchObject([{ id: 2 }]);
    });

    test("ends at a wall in the way", () => {
      const square = squareAt(LANDS) ?? -1;

      const [killed] = all(kick({ slugs: [aSlug(stunned)], structures: [aStructure({ square })] }), "killed");

      expect(killed?.to?.x).toBeGreaterThan(stunned.x);
      expect(killed?.to?.x).toBeLessThan(squareCenter(square).x - TILE_SIZE / 2);
    });

    test("throws a beetle that lives through it as far", () => {
      const after = kick({ beetles: [aBeetle({ ...stunned, hp: 100 })] });

      expect(after.farm.beetles).toMatchObject([{ hp: 100 - BEETLE.finishDamage, x: expect.closeTo(LANDS.x, 6) as number, z: LANDS.z }]);
    });

    test("is a kick like any other without the hybrid, or for the partner", () => {
      const slugs = [aSlug(stunned), aSlug({ ...LANDS, id: 2 })];
      for (const after of [kick({ slugs }, treeWith({ agility: DEVOTED })), kick({ slugs }, BRAWLER, partner)]) {
        expect(all(after, "killed")[0]).not.toHaveProperty("to");
        expect(poiseOf(after, 2)).toBeUndefined();
      }
    });
  });

  test("a Tank's stamina comes back 15% slower, after the same rest", () => {
    const afterOneSecond = (trees: Pick<Farm, "skills">) => own(run(nightFor(slot, { ...OPEN, stamina: 0 }, trees), 1)).stamina;

    expect(afterOneSecond(treeIn(slot, treeWith({ strength: DEVOTED })))).toBeCloseTo(28.9, 6);
    expect(afterOneSecond(treeIn(partner, treeWith({ strength: DEVOTED })))).toBeCloseTo(STAMINA.regain, 6);
  });

  describe("what a build does to a shot", () => {
    const LEVEL_ONE = { shooter: SHOOTER.damage, crossbow: CROSSBOW.levels[0].damage, mortar: MORTAR.levels[0].damage, blunderbuss: BLUNDERBUSS.levels[0].damage, wobbler: WOBBLER.levels[0].damage } as const;
    /** This seat's one shot at a tough slug this many meters off, as the first event of it says, over what the weapon does without a build. */
    function shot(weapon: Weapon, meters: number, tree: Tree, pest: Partial<Slug> = {}, whose: Slot = slot) {
      const slugs = [aSlug({ x: OPEN.x + meters, z: OPEN.z, hp: 5000, maxHp: 5000, ...pest })];
      const start = nightFor(slot, { ...OPEN, angle: 0, aimDistance: meters, tool: weapon }, { ...ARMED, ...treeIn(whose, tree), slugs });
      const [hit] = all(fight(tap(start, slot), 1), "hit");
      return { times: (hit?.damage ?? 0) / LEVEL_ONE[weapon], poise: hit?.poise };
    }
    const MIDDLING = 4;
    const every = (tree: Tree, meters = MIDDLING) => (["shooter", "crossbow", "mortar", "blunderbuss"] as const).map((weapon) => Number(shot(weapon, meters, tree).times.toFixed(6)));

    test("each leaning and devotion on each weapon, by its weight", () => {
      expect(every(EMPTY_TREE)).toEqual([1, 1, 1, 1]);
      expect(every(treeWith({ agility: LEANING }))).toEqual([1.1, 1.1, 1, 1]);
      expect(every(treeWith({ agility: DEVOTED }))).toEqual([1.2, 1.2, 1, 1]);
      expect(every(treeWith({ strength: LEANING }))).toEqual([1, 1, 1.1, 1.1]);
      expect(every(treeWith({ strength: DEVOTED }))).toEqual([1, 1, 1.2, 1.2]);
      expect(every(treeWith({ craft: LEANING }))).toEqual([0.95, 0.95, 0.95, 0.95]);
      expect(every(treeWith({ craft: DEVOTED }))).toEqual([0.9, 0.9, 0.9, 0.9]);
    });

    test("the Pink Wobbler is a light weapon that is only ever near, and Quick hands and Gunner leave its wait alone", () => {
      const swung = (tree: Tree) => Number(shot("wobbler", 1.5, tree).times.toFixed(6));
      const waitWith = (tree: Tree) => gunOf("wobbler", { ...newFarm(1), ...ARMED, skills: [tree, EMPTY_TREE] })?.cooldown;

      expect([{}, { agility: LEANING }, { agility: DEVOTED }, { strength: DEVOTED }, { aim: DEVOTED }].map((points) => swung(treeWith(points)))).toEqual([1, 1.1, 1.2, 1, 0.8]);
      expect(waitWith(treeWith({ strength: DEVOTED, aim: 20 }))).toBe(WOBBLER.levels[0].cooldown);
      expect(stepBack("wobbler", treeIn(slot, treeWith({ agility: DEVOTED })))).toBe(0);
    });

    test("Follow through sends on what flies, and a swing does not", () => {
      const slugs = [aSlug({ x: OPEN.x + 1.5, z: OPEN.z, hp: 1 }), aSlug({ id: 2, x: OPEN.x + 3.5, z: OPEN.z })];
      const start = nightFor(slot, { ...OPEN, angle: 0, tool: "wobbler" }, { ...ARMED, ...treeIn(slot, treeWith({ aim: 20 })), slugs });

      const after = fight(tap(start, slot), 1);

      expect(all(after, "killed").map(({ id }) => id)).toEqual([slugs[0]?.id]);
      expect([all(after, "ricochet"), all(after, "hit"), after.shots]).toEqual([[], [], []]);
    });

    test("Sharp and Marksman do more beyond 6 m, less within 3, and the same between", () => {
      const at = (tree: Tree) => [2.9, 3.1, 5.9, 6.2].map((meters) => Number(shot("crossbow", meters, tree).times.toFixed(6)));

      expect(at(treeWith({ aim: LEANING }))).toEqual([0.9, 1, 1, 1.1]);
      expect(at(treeWith({ aim: DEVOTED }))).toEqual([0.8, 1, 1, 1.2]);
      // A tomato that bursts far off was fired from here.
      expect(shot("mortar", 7, treeWith({ aim: DEVOTED })).times).toBeCloseTo(1.2, 9);
    });

    test("a build's shares are added and never multiplied: Dancer and Sharp beyond 6 m do 30% more", () => {
      expect(shot("crossbow", 7, treeWith(PLANNED.dancer)).times).toBeCloseTo(1.3, 9);
      expect(shot("mortar", 4, treeWith(PLANNED.tank)).times).toBeCloseTo(1.15, 9);
      expect(shot("mortar", 7, treeWith(PLANNED.gunner)).times).toBeCloseTo(1.4, 9);
    });

    test("a weak point and a stun multiply what a build makes of the shot, and Marksman's stun is 1.75 times", () => {
      const dancer = treeWith({ agility: DEVOTED });

      expect(shot("crossbow", MIDDLING, dancer, { act: "recover" }).times).toBeCloseTo(1.2 * 2, 9);
      expect(shot("crossbow", MIDDLING, dancer, { act: "recover", staggered: 1.5 }).times).toBeCloseTo(1.2 * 2 * 1.5, 9);
      expect(shot("crossbow", MIDDLING, treeWith({ aim: LEANING }), { staggered: 1.5 }).times).toBeCloseTo(1.5, 9);
      expect(shot("crossbow", MIDDLING, treeWith({ aim: DEVOTED }), { staggered: 1.5 }).times).toBeCloseTo(1.75, 9);
      expect(shot("crossbow", MIDDLING, treeWith({ aim: DEVOTED }), { staggered: 1.5 }, partner).times).toBeCloseTo(1.5, 9);
    });

    test("Snare's shots do 15% more to a slowed pest, less Handy's 5, and as ever to one that is not", () => {
      const snare = treeWith({ aim: LEANING, craft: LEANING });

      expect(shot("crossbow", MIDDLING, snare, { slowed: 2 }).times).toBeCloseTo(1.1, 9);
      expect(shot("crossbow", MIDDLING, snare).times).toBeCloseTo(0.95, 9);
      expect(shot("crossbow", MIDDLING, treeWith({ aim: LEANING, craft: LEANING - 1 }), { slowed: 2 }).times).toBeCloseTo(1, 9);
      // The tomato's own slowing comes with its burst, too late for itself.
      expect(shot("mortar", MIDDLING, snare).times).toBeCloseTo(0.95, 9);
    });

    test("no build touches poise, and the partner's build does nothing", () => {
      const everything = treeWith({ agility: DEVOTED, strength: 4, aim: DEVOTED, craft: LEANING }, ["heavyHand"]);

      expect(shot("crossbow", 7, everything).times).toBeCloseTo(1.35, 9);
      expect(shot("crossbow", 7, everything).poise).toBe(CROSSBOW.poise);
      expect(shot("crossbow", 7, everything, {}, partner).times).toBe(1);
    });

    test("how far a pest stands is counted from the shooter, also where a bolt flies on from a kill", () => {
      const slugs = [aSlug({ id: 1, x: 7, z: OPEN.z, hp: 1 }), aSlug({ id: 2, x: 9, z: OPEN.z + 1, hp: 5000, maxHp: 5000 })];
      const start = nightFor(slot, { ...OPEN, angle: 0, tool: "crossbow" }, { ...ARMED, weapons: { crossbow: 3, mortar: 0, blunderbuss: 0 }, ...treeIn(slot, treeWith({ aim: DEVOTED })), slugs });

      const after = fight(tap(start, slot), 1);

      expect(all(after, "ricochet")).toHaveLength(1);
      expect(all(after, "hit").map(({ damage }) => damage / CROSSBOW.levels[2].damage)).toEqual([expect.closeTo(1.2, 9)]);
    });

    test("up close every seed of the blunderbuss does less, those too that find the pest after the first has thrown it", () => {
      // Steady enough that no seed stuns it.
      const slugs = [aSlug({ x: 2, z: OPEN.z, hp: 5000, maxHp: 5000, poise: 1000, sinceHit: 0 })];
      const start = nightFor(slot, { ...OPEN, angle: 0, tool: "blunderbuss" }, { ...ARMED, ...treeIn(slot, treeWith({ aim: DEVOTED })), slugs });

      const hits = all(fight(tap(start, slot), 1), "hit");

      expect(hits.length).toBeGreaterThan(1);
      for (const { damage } of hits) expect(damage).toBeCloseTo(BLUNDERBUSS.levels[0].damage * 0.8, 9);
    });

    describe("Skirmisher", () => {
      const skirmisher = treeWith({ agility: LEANING, aim: LEANING });
      /** Damage of the shots fired with the trigger down from `wait` seconds after a dodge on, over the crossbow's own. */
      function after(wait: number, tree: Tree, whose: Slot = slot, player: Partial<Player> = {}) {
        // Neither far nor near, wherever it crawls meanwhile.
        const slugs = [aSlug({ x: OPEN.x + 5, z: OPEN.z, hp: 5000, maxHp: 5000 })];
        const start = nightFor(slot, { ...OPEN, angle: 0, tool: "crossbow", roll: ROLL.ticks - 1, input: { x: 1, z: 0 }, ...player }, { ...ARMED, ...treeIn(whose, tree), slugs });
        // The dodge's last two ticks, and then the wait.
        const rested = run(start, 2 / TICK_HZ + wait);
        return all(fight(applyAction(rested, slot, { type: "shoot", down: true }), 1.2), "hit").map(({ damage }) => Number((damage / CROSSBOW.levels[0].damage).toFixed(6)));
      }

      test("the first shot within a second of a dodge does a quarter more on top of the build, and the second no more", () => {
        expect(after(0, skirmisher).slice(0, 2)).toEqual([1.1 * 1.25, 1.1].map((times) => Number(times.toFixed(6))));
        expect(after(0.9, skirmisher)[0]).toBeCloseTo(1.375, 6);
      });

      test("not after more than a second, not without the hybrid, and not for the partner", () => {
        expect(after(1.05, skirmisher)[0]).toBeCloseTo(1.1, 6);
        expect(after(0, treeWith({ agility: LEANING, aim: LEANING - 1 }))[0]).toBeCloseTo(1.1, 6);
        expect(after(0, skirmisher, partner)[0]).toBe(1);
      });

      test("a spring stock's throw is no dodge", () => {
        expect(after(0, skirmisher, slot, { thrown: true })[0]).toBeCloseTo(1.1, 6);
      });

      test("a spring stock's shot fired in a dodge's last ticks is the first one, and the next is as ever", () => {
        const outfit = { ...NO_OUTFIT, blueprints: ["springStock"], fitted: { ...NO_OUTFIT.fitted, blunderbuss: "springStock" } } as const;
        const kit = slot === 0 ? { outfit } : { outfit: NO_OUTFIT, second: { ...newFarm(1).second, ...ARMED, outfit } };
        // On its eighth tick a dodge gives way to a throw, and the shot goes off at once.
        const dodging = nightFor(slot, { ...OPEN, tool: "blunderbuss", roll: ROLL.recovery, limber: 1, input: { x: 1, z: 0 } }, { ...ARMED, ...kit, ...treeIn(slot, skirmisher) });

        const fired = applyAction(dodging, slot, { type: "spring", seq: 5, angle: 0 });

        expect(fired.shots[0]?.gun.damage).toBeCloseTo(LEVEL_ONE.blunderbuss * 1.25, 9);
        expect(own(run(fired, 0.2)).limber).toBe(0);
      });
    });

    test("a turret's shots know no build", () => {
      const structures = [aStructure({ kind: "turret", hp: 0, square: squareAt({ x: 0, z: -4 }) ?? -1 })];
      const slugs = [aSlug({ x: 5, z: -4, hp: 5000, maxHp: 5000 })];
      const tree = treeWith({ agility: DEVOTED, strength: DEVOTED, aim: DEVOTED });

      const after = fight(testWorld({ farm: { ...QUIET_NIGHT, structures, slugs, skills: [tree, tree] }, one: FAR, two: FAR }), 1);

      expect(all(after, "hit")[0]?.damage).toBe(TURRET.damage);
    });
  });

  test("a Tank dodges 3.3 m, in as many ticks and for as much stamina as anyone", () => {
    const start = applyAction(nightFor(slot, OPEN, treeIn(slot, treeWith({ strength: DEVOTED }))), slot, { type: "roll", x: 1, z: 0, seq: 1 });

    expect(own(start).stamina).toBe(STAMINA.max - ROLL.cost);
    expect(own(run(start, (ROLL.ticks - 1) / TICK_HZ)).roll).toBe(ROLL.ticks);
    expect(own(run(start, 1)).x - OPEN.x).toBeCloseTo(3.3, 6);
    expect(all(run(start, 1), "rolled")).toHaveLength(1);
  });
});
