// What each rank of docs/SKILLS.md, section 2, does on the farm, for either seat and never for the partner.
import { describe, expect, test } from "vitest";
import { type Action, applyAction } from "./actions";
import { squareAt, tileCenter } from "./field";
import { isSafe } from "./movement";
import { hurtPlayers } from "./past";
import { endNight } from "./phases";
import { EMPTY_TREE, type RankId, type Tree } from "./skills";
import { bodyOfSeat, EMPTY_TILE, type Farm, type GameEvent, newFarm, newPlayer, NO_OUTFIT, type Player, type Slot, type Tile, type World } from "./state";
import { aSlug, aStructure, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { CROPS, CROSSBOW, FINISH, KITCHEN, PERFECT, PLAYER_RADIUS, POISE, REVIVE_SECONDS, REVIVED_HP, ROLL, SHOOTER, STAMINA, TICK_HZ, WALL, WEAK_DAMAGE } from "./tuning";

const SEATS: readonly Slot[] = [0, 1];
const HOLD = { type: "interact", down: true, tile: null, dish: null } as const;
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

  test("Second wind's kick gives 37 stamina, up to a full bar, and Grit's no more health than the player can have", () => {
    const kicked = (ranks: Partial<Record<RankId, number>>, whose: Slot, before: Partial<Player>) => {
      const world = worldFor(slot, { ...OPEN, ...before }, { ...QUIET_NIGHT, ...skilled(whose, ranks), slugs: [aSlug({ ...OPEN, staggered: 1 })] });
      return own(applyAction(world, slot, HOLD));
    };

    expect(kicked({ secondWind: 4 }, slot, { stamina: 10 }).stamina).toBe(47);
    expect(kicked({ secondWind: 4 }, partner, { stamina: 10 }).stamina).toBe(10 + FINISH.stamina);
    expect(kicked({ wind: 4, secondWind: 4, grit: 4 }, slot, { stamina: 100, hp: 118 })).toMatchObject({ stamina: 120, hp: 120 });
    expect(kicked({ grit: 4 }, partner, { hp: 98 }).hp).toBe(100);
  });

  test("Grit fills up to 120 at dawn and from mushrooms, and leaves what a partner's help gives back as it is", () => {
    const gritty = skilled(slot, { grit: 4 });

    const dawn = endNight(worldFor(slot, { hp: 3 }, { ...QUIET_NIGHT, ...gritty }), 0);
    const finds = [{ id: 9, kind: "mushrooms", crop: "carrot", ...OPEN }] as const;
    const eaten = applyAction(worldFor(slot, { ...OPEN, hp: 110 }, { finds, ...gritty }), slot, HOLD);
    const down = worldFor(slot, { ...OPEN, hp: 0 }, { ...QUIET_NIGHT, ...gritty });
    const beside = { ...down, players: down.players.map((each) => ({ ...each, ...OPEN })) };

    expect([own(dawn).hp, playerIn(dawn, partner).hp]).toEqual([120, 100]);
    expect(own(eaten).hp).toBe(120);
    expect(own(run(applyAction(beside, partner, HOLD), REVIVE_SECONDS + 0.1)).hp).toBe(REVIVED_HP);
  });

  test("whoever sits down has the seat's own health and breath from the start", () => {
    const farm = { ...newFarm(1), ...skilled(slot, { grit: 4, wind: 4 }) };

    expect(newPlayer(slot, "Ann", bodyOfSeat(farm, slot))).toMatchObject({ hp: 120, stamina: 120 });
    expect(newPlayer(partner, "Bob", bodyOfSeat(farm, partner))).toEqual(newPlayer(partner, "Bob"));
  });

  test("Sharp knife chops a dish in 2 seconds, not 3, and in 1 with the chef belt", () => {
    const chopping = (farm: Partial<Farm>) => worldFor(slot, { ...KITCHEN.board, chopping: { dish: "soup", seconds: 0 } }, { crops: { carrot: 9, tomato: 0, pumpkin: 0, mushroom: 0 }, ...farm });
    const isDone = (farm: Partial<Farm>, seconds: number) => own(run(chopping(farm), seconds)).carrying !== null;
    const sharp = skilled(slot, { sharpKnife: 4 });
    const belt = { ...NO_OUTFIT, worn: { boots: null, belt: "chef" as const } };
    const belted = slot === 0 ? { outfit: belt } : { outfit: NO_OUTFIT, second: { ...newFarm(1).second, outfit: belt } };

    expect([isDone(sharp, 1.9), isDone(sharp, 2.1)]).toEqual([false, true]);
    expect([isDone({ ...sharp, ...belted }, 0.9), isDone({ ...sharp, ...belted }, 1.1)]).toEqual([false, true]);
    expect([isDone(skilled(partner, { sharpKnife: 4 }), 2.9), isDone(skilled(partner, { sharpKnife: 4 }), 3.1)]).toEqual([false, true]);
  });

  test("Long arm plants, waters and picks from 3 m, and no farther", () => {
    const tile = 5;
    const { x, z } = tileCenter(tile);
    const ripe = { ...EMPTY_TILE, crop: "carrot", grown: CROPS.carrot.days } as const;
    const tileAs = (each: Tile) => ({ tiles: newFarm(1).tiles.map((_, index) => (index === tile ? each : EMPTY_TILE)) });
    // West of the tile, so nothing nearer is in reach.
    const from = (meters: number, farm: Partial<Farm>) => worldFor(slot, { x: x - meters, z }, farm);
    const works = (meters: number, trees: Pick<Farm, "skills">) => {
      const does = (each: Tile, action: Action) => {
        const world = from(meters, { ...trees, ...tileAs(each), seeds: { ...newFarm(1).seeds, carrot: 3 } });
        return applyAction(world, slot, action).farm.tiles[tile] !== world.farm.tiles[tile];
      };
      return [
        does(EMPTY_TILE, { type: "use", tool: "seeds", tile, crop: "carrot" }),
        does({ ...ripe, grown: 0 }, { type: "use", tool: "can", tile }),
        does(ripe, { ...HOLD, tile }),
      ];
    };
    const long = skilled(slot, { longArm: 4 });

    expect([works(2.39, long), works(2.99, long), works(3.01, long)]).toEqual([[true, true, true], [true, true, true], [false, false, false]]);
    expect([works(2.39, skilled(partner, { longArm: 4 })), works(2.41, skilled(partner, { longArm: 4 }))]).toEqual([[true, true, true], [false, false, false]]);
  });

  test("Long arm goes on picking from 3 m while E is held", () => {
    // Two crops of a kind, one behind the other in their plot: 2.4 and 2.8 m from the player.
    const near = tileCenter(5);
    const ripe = { ...EMPTY_TILE, crop: "carrot", grown: CROPS.carrot.days } as const;
    const tiles = newFarm(1).tiles.map((_, index) => (index === 5 || index === 1 ? ripe : EMPTY_TILE));
    const picked = (trees: Pick<Farm, "skills">) => run(applyAction(worldFor(slot, { x: near.x - 2.39, z: near.z }, { ...trees, tiles }), slot, { ...HOLD, tile: 5 }), 1).farm.report.harvested;

    expect([picked(skilled(slot, { longArm: 4 })), picked(skilled(partner, { longArm: 4 }))]).toEqual([2, 1]);
  });

  test("Mender gives a wall 18 health for one seed, not 10", () => {
    const square = squareAt({ x: 1.5, z: -2.5 }) ?? -1;
    const mending = (trees: Pick<Farm, "skills">) => {
      const world = worldFor(slot, OPEN, { ...trees, structures: [aStructure({ square, hp: 20 })], byproducts: { carrot: 0, tomato: 0, pumpkin: 5, mushroom: 0 } });
      return run(applyAction(world, slot, HOLD), WALL.repairSeconds + 0.1).farm.structures[0]?.hp;
    };

    expect([mending(skilled(slot, { mender: 4 })), mending(skilled(partner, { mender: 4 }))]).toEqual([38, 30]);
  });
});
