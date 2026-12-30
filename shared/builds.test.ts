// What leaning, devotion and hybrids give and cost: docs/SKILLS.md, sections 4 and 5, row by row, for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { applyAction } from "./actions";
import { hurtPlayers } from "./past";
import { type Body, bodyOf, EMPTY_TREE, isHeavy, type Tree } from "./skills";
import { type Farm, type GameEvent, NO_OUTFIT, type Player, type Slot, type Weapon, type World } from "./state";
import { aSlug, playerIn, QUIET_NIGHT, run, testWorld, treeWith } from "./testWorld";
import { BLUNDERBUSS, FINISH, HIT, ROLL, STAMINA, TICK_HZ } from "./tuning";

const SEATS: readonly Slot[] = [0, 1];
const OPEN = { x: 0, z: -2.5 };
const FAR = { x: 11, z: 11 };
const HOLD = { type: "interact", down: true, tile: null, dish: null } as const;
const LEANING = 8;
const DEVOTED = 14;
const bodyWith = (tree: Tree): Body => bodyOf(NO_OUTFIT, tree);
/** The farm's trees with this one in one seat, and none in the other. */
const treeIn = (slot: Slot, tree: Tree): Pick<Farm, "skills"> => ({ skills: slot === 0 ? [tree, EMPTY_TREE] : [EMPTY_TREE, tree] });
/** One seat's player as told, and the partner out of the way, in a night that brings nobody. */
const nightFor = (slot: Slot, player: Partial<Player>, farm: Partial<Farm>): World =>
  testWorld({ farm: { ...QUIET_NIGHT, ...farm }, ...(slot === 0 ? { one: player, two: FAR } : { one: FAR, two: player }) });
const all = <T extends GameEvent["type"]>(world: World, type: T) => world.events.filter((event): event is GameEvent & { readonly type: T } => event.type === type);
const ARMED = { weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: { carrot: 50, tomato: 50, pumpkin: 50, mushroom: 0 } } as const;

test("weapons have a weight: the Seed Shooter and the crossbow are light, the mortar and the blunderbuss heavy", () => {
  expect((["shooter", "crossbow", "mortar", "blunderbuss"] as const).filter(isHeavy)).toEqual(["mortar", "blunderbuss"]);
  expect((["seeds", "can", "wall"] as const).some(isHeavy)).toBe(false);
});

describe("what a build does to a body", () => {
  test.each([
    ["Light-footed", { agility: LEANING }, { thrown: 1.25 }],
    ["Dancer", { agility: DEVOTED }, { thrown: 1.5 }],
    ["Sturdy", { strength: LEANING }, { thrown: 0.75, hp: 120 }],
    ["Tank", { strength: DEVOTED }, { thrown: 0.5, hp: 130, regain: STAMINA.regain * 0.85 }],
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

  test("a Tank's stamina comes back 15% slower, after the same rest", () => {
    const afterOneSecond = (trees: Pick<Farm, "skills">) => own(run(nightFor(slot, { ...OPEN, stamina: 0 }, trees), 1)).stamina;

    expect(afterOneSecond(treeIn(slot, treeWith({ strength: DEVOTED })))).toBeCloseTo(28.9, 6);
    expect(afterOneSecond(treeIn(partner, treeWith({ strength: DEVOTED })))).toBeCloseTo(STAMINA.regain, 6);
  });

  test("a Tank dodges 3.3 m, in as many ticks and for as much stamina as anyone", () => {
    const start = applyAction(nightFor(slot, OPEN, treeIn(slot, treeWith({ strength: DEVOTED }))), slot, { type: "roll", x: 1, z: 0, seq: 1 });

    expect(own(start).stamina).toBe(STAMINA.max - ROLL.cost);
    expect(own(run(start, (ROLL.ticks - 1) / TICK_HZ)).roll).toBe(ROLL.ticks);
    expect(own(run(start, 1)).x - OPEN.x).toBeCloseTo(3.3, 6);
    expect(all(run(start, 1), "rolled")).toHaveLength(1);
  });
});
