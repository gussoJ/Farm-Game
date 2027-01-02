import { describe, expect, test } from "vitest";
import { applyAction, interactionFor } from "./actions";
import { swollen } from "./bloated";
import { tileCenter } from "./field";
import { type Blow, strikeEnemy } from "./hits";
import { isUp } from "./moles";
import { EMPTY_TILE, type Farm, type Find, type GameEvent, type Harvester, type Mole, type Player, type Slot, type Weapon, type World } from "./state";
import { knownGuns } from "./testGuns";
import { aMole, aSlug, bareFarm, playerIn, QUIET_NIGHT, run, testWorld } from "./testWorld";
import { BLOATED, CROSSBOW, FINDS, HARVESTER, MOLE, PLAYER_MAX_HP, POISE } from "./tuning";

// What only exists once the pests of phase 8, crossfire and carried mushrooms are in one game.
const AWAY = { x: 12, z: 10 };
const CROP = 0;
const SPOT = tileCenter(CROP);
const TILES = bareFarm().tiles.map((_, tile) => (tile === CROP || tile === 40 ? { ...EMPTY_TILE, crop: "carrot" as const, grown: 1 } : EMPTY_TILE));
const night = (farm: Partial<Farm>, one: Partial<Player> = AWAY): World => testWorld({ farm: { ...QUIET_NIGHT, slugsToCome: 1, tiles: TILES, ...farm }, one, two: { x: -12, z: 10 } });
const HARDY = { hp: 500, maxHp: 500 } as const;
const blinking = (changes: Partial<Mole> = {}): Mole => aMole({ act: "blink", x: SPOT.x, z: SPOT.z + MOLE.beside, goal: { tile: CROP }, ...changes });
const taking = (changes: Partial<Harvester> = {}): Harvester => ({ ...SPOT, id: 50, hp: HARVESTER.hp, maxHp: HARVESTER.hp, act: "take", since: 0.5, angle: 0, slowed: 0, loot: null, ...changes });
const blow = (weapon: Weapon, slot: Slot): Blow => ({ gun: knownGuns[weapon], angle: 0, slot, from: { x: -6, z: 0 } });
const DEADLY: Blow = { gun: { damage: 999, cooldown: 0, pierces: false, splash: 0, slowSeconds: 0 }, angle: 0, slot: 0 };
const typesOf = (events: readonly GameEvent[]) => events.map(({ type }) => type);

describe("crossfire on a pest of phase 8", () => {
  /** A seed of one player's, then a bolt of the other's half a second later. */
  function pair(farm: Farm, id: number) {
    const first = strikeEnemy(farm, [], id, blow("shooter", 0)).farm;
    return strikeEnemy({ ...first, secondsLeft: first.secondsLeft - 0.5 }, [], id, blow("crossbow", 1));
  }

  test.each<[string, Partial<Farm>, number]>([
    ["a mole that is up", { moles: [blinking(HARDY)] }, 7],
    ["a harvester pest at its crop", { harvesters: [taking(HARDY)] }, 50],
    ["a harvester pest on the run", { harvesters: [taking({ ...HARDY, act: "run" })] }, 50],
    ["a gold sack", { harvesters: [taking({ ...HARDY, act: "run", loaded: true })] }, 50],
    ["a bloated slug", { slugs: [{ ...swollen(aSlug()), ...HARDY }] }, 1],
  ])("takes double poise off %s, tells it, and can stagger it", (_who, farm, id) => {
    const struck = pair(night(farm).farm, id);
    const [hit] = [...struck.farm.moles, ...struck.farm.harvesters, ...struck.farm.slugs];

    expect(struck).toMatchObject({ crossed: true, poise: 2 * CROSSBOW.poise });
    expect(hit?.staggered).toBe(POISE.stagger);
  });

  test("has nothing to work on under the ground: a shell on a mound pushes the mole up, and no weapon had hit it", () => {
    const up = strikeEnemy(night({ moles: [aMole(HARDY)] }).farm, [], 7, blow("mortar", 0));

    expect(up.crossed).toBeUndefined();
    expect(up.farm.moles[0]).toMatchObject({ act: "hurt", hp: HARDY.hp, staggered: POISE.stagger });
  });

  test("is not begun by a bloated slug's burst, which is no weapon", () => {
    const { farm } = strikeEnemy(night({ slugs: [swollen(aSlug({ ...SPOT, id: 1 }))], moles: [blinking(HARDY)] }).farm, [], 1, DEADLY);
    const struck = strikeEnemy(farm, [], 7, blow("crossbow", 1));

    expect(farm.moles[0]?.hp).toBeLessThan(HARDY.hp);
    expect(struck.crossed).toBeUndefined();
  });
});

describe("a bloated slug that bursts", () => {
  const beside = (farm: Partial<Farm>): Farm => night({ slugs: [swollen(aSlug({ x: SPOT.x - 1, z: SPOT.z }))], ...farm }).farm;

  test("beside a blinking mole hurts it doubly, throws it out of its hole and saves the crop, if a player shot it", () => {
    const struck = strikeEnemy(beside({ moles: [blinking()] }), [], 1, DEADLY);

    expect(struck.farm.moles).toEqual([]);
    expect(typesOf(struck.events)).toEqual(expect.arrayContaining(["popped", "killed", "thrownOff"]));
    const hardy = strikeEnemy(beside({ moles: [blinking(HARDY)] }), [], 1, DEADLY).farm.moles[0];
    expect(hardy).toMatchObject({ act: "hurt", goal: null, hp: HARDY.hp - 2 * BLOATED.pestDamage });
  });

  test("leaves a mound alone", () => {
    const mound = aMole({ x: SPOT.x, z: SPOT.z });

    expect(strikeEnemy(beside({ moles: [mound] }), [], 1, DEADLY).farm.moles).toEqual([mound]);
  });

  test("beside a harvester pest throws it off its crop, and one that is nearly dead drops what it carries into the store", () => {
    const thrown = strikeEnemy(beside({ harvesters: [taking(HARDY)] }), [], 1, DEADLY);
    const before = beside({ harvesters: [taking({ act: "carry", loot: "pumpkin", hp: 10 })] });
    const dropped = strikeEnemy(before, [], 1, DEADLY);

    expect(thrown.farm.harvesters[0]).toMatchObject({ act: "hurt", hp: HARDY.hp - 2 * BLOATED.pestDamage });
    expect(typesOf(thrown.events)).toContain("thrownOff");
    expect(dropped.farm.harvesters).toEqual([]);
    expect(dropped.farm.crops.pumpkin).toBe(before.crops.pumpkin + 1);
    expect(typesOf(dropped.events)).toEqual(expect.arrayContaining(["popped", "killed", "dropped"]));
  });

  test("by itself hurts both and dazes neither: the mole stays in its hole, and the harvester pest it shoves off its crop runs back to start over", () => {
    const start = night({ slugs: [{ ...swollen(aSlug({ x: SPOT.x - 1, z: SPOT.z })), act: "windup", since: BLOATED.swellSeconds }], moles: [blinking(HARDY)], harvesters: [taking(HARDY)] });
    const { farm, events } = run(start, 0.05);

    expect(typesOf(events)).toContain("popped");
    expect(typesOf(events)).not.toContain("thrownOff");
    expect([farm.moles[0]?.act, farm.harvesters[0]?.act]).toEqual(["blink", "run"]);
    expect([farm.moles[0]?.hp, farm.harvesters[0]?.hp].every((hp) => hp !== undefined && hp < HARDY.hp)).toBe(true);
  });
});

describe("a mushroom lying where a mole comes up", () => {
  const LYING: Find = { id: 9, kind: "mushrooms", crop: "carrot", x: SPOT.x, z: SPOT.z + MOLE.beside };
  const E = { type: "interact", down: true, tile: null, dish: null } as const;
  const mound = aMole({ x: LYING.x, z: LYING.z + 0.3, goal: { tile: CROP } });

  test("stays there through the rise and the bite, whether it was thrown or grew there", () => {
    for (const find of [LYING, { ...LYING, lands: 5000 }]) {
      let now = night({ moles: [mound], finds: [find] });
      for (let tick = 0; tick < 60; tick += 1) now = run(now, 0.05);

      expect(now.farm.tiles[CROP]?.crop).toBeNull();
      expect(now.farm.finds).toEqual([find]);
    }
  });

  test("waits while E stomps the mole up and kicks it, and is E's again after that", () => {
    const start = night({ moles: [mound], finds: [LYING] }, { x: LYING.x, z: LYING.z, hp: 40 });
    const doing = (world: World) => interactionFor(world, playerIn(world, 0), null, null)?.kind;

    const up = applyAction(start, 0, E);
    const kicked = applyAction(up, 0, E);
    const fed = applyAction(kicked, 0, E);

    expect([doing(start), doing(up)]).toEqual(["stomp", "finish"]);
    expect(kicked.farm.moles.filter(isUp)).toEqual([]);
    expect(kicked.farm.finds).toEqual([LYING]);
    expect(fed.farm.finds).toEqual([]);
    expect(playerIn(fed, 0).hp).toBe(Math.min(PLAYER_MAX_HP, playerIn(kicked, 0).hp + FINDS.heal));
  });
});
