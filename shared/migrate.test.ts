import { describe, expect, test } from "vitest";
import { upgradeFarm } from "./migrate";
import { orderFor } from "./economy";
import { squareAt, tileCenter } from "./field";
import { SAVED_IN_M1 } from "./savedInM1";
import { SAVED_IN_M2 } from "./savedInM2";
import { BUILT_IN_M3 } from "./builtInM3";
import { SAVED_IN_M3 } from "./savedInM3";
import { SAVED_IN_P1 } from "./savedInP1";
import { SAVED_IN_P3, SAVED_IN_P3_AT_NIGHT } from "./savedInP3";
import { SAVED_IN_P4, SAVED_IN_P4_AT_NIGHT } from "./savedInP4";
import { SAVED_IN_P5, SAVED_IN_P5_AT_NIGHT } from "./savedInP5";
import { SAVED_IN_P16, SAVED_IN_P16_AT_NIGHT } from "./savedInP16";
import { SAVED_IN_P17, SAVED_IN_P17_AT_NIGHT } from "./savedInP17";
import { NEW_BOOK, NEW_NIGHT, starsOf } from "./book";
import { count } from "./counting";
import { pestsOf } from "./nights";
import { stepWorld } from "./simulation";
import { EMPTY_TREE } from "./skills";
import { type Buildable, type CropCounts, type Farm, EMPTY_TILE, newFarm, NO_CROPS, NO_FINE, NO_OUTFIT, PHASE_16_START, PHASE_4_START, PHASE_8_START } from "./state";
import { zoneOfTile } from "./world";
import { inStock } from "./structures";
import { run, testWorld } from "./testWorld";
import { SOIL, TICK_HZ, TILE_COUNT } from "./tuning";

const away = { x: 11, z: 11 };
/** What phase 17 adds to the tech of every older save. */
const NO_NEW_TURRETS = { mortarTurret: 0, boltThrower: 0, crowRattle: 0 };
/** Both seats' ammunition together, which an upgrade shares out but never changes. */
const total = ({ byproducts, second }: Farm): CropCounts => ({
  ...NO_CROPS,
  carrot: byproducts.carrot + second.byproducts.carrot,
  tomato: byproducts.tomato + second.byproducts.tomato,
  pumpkin: byproducts.pumpkin + second.byproducts.pumpkin,
});

describe("a farm saved in phase 3", () => {
  const farm = upgradeFarm(SAVED_IN_P3);
  const old = SAVED_IN_P3;

  test("keeps everything it had, in the middle of its day", () => {
    const { day, phase, secondsLeft, money, raises, streak, compost, branches, crateBonus, structures, walls, thorns, finds, nextId, random } = old;
    expect(farm).toMatchObject({ version: 10, day, phase, secondsLeft, money, raises, streak, compost, branches, crateBonus, structures, walls, thorns, finds, nextId, random });
    expect(farm).toMatchObject({ weapons: old.weapons, tech: old.tech, report: old.report });
    expect(farm.seeds).toEqual({ ...old.seeds, mushroom: 0 });
    expect(farm.crops).toEqual({ ...old.crops, mushroom: 0 });
    expect(farm.byproducts).toEqual({ ...old.byproducts, mushroom: 0 });
    expect(farm.fine).toEqual({ ...old.fine, mushroom: NO_FINE.mushroom });
    expect(farm.order).toEqual({ ...old.order, stew: 0, skillet: 0, feast: 0 });
    expect(farm.crate).toEqual({ ...old.crate, stew: 0, skillet: 0, feast: 0 });
  });

  test("keeps the second seat's own weapons, ammunition and can, with no blueprints or gear yet", () => {
    expect(farm.second).toEqual({ ...old.second, weapons: { ...old.second.weapons, wobbler: 0 }, byproducts: { ...old.second.byproducts, mushroom: 0 }, outfit: NO_OUTFIT, found: [], pocket: 0 });
  });

  test("keeps its pie cooking, and the barn's stove is cold", () => {
    expect(farm.stoves).toEqual([old.stoves[0], null, null]);
  });

  test("keeps its 48 tiles as they were, and gets the land beyond as a new farm has it", () => {
    expect(farm.tiles).toHaveLength(TILE_COUNT);
    old.tiles.forEach((tile, index) => { expect(farm.tiles[index]).toEqual({ ...tile, overgrown: false }); });
    const beyond = farm.tiles.slice(old.tiles.length);
    expect(beyond).toEqual(newFarm(1).tiles.slice(old.tiles.length));
    expect(beyond.filter(({ overgrown }) => overgrown)).toHaveLength(36);
  });

  test("owns no land, materials, blueprints or gear yet", () => {
    expect(farm).toMatchObject(PHASE_4_START);
  });

  test("plays on: the next tick of its day runs", () => {
    expect(run(testWorld({ farm }), 0.1).farm.version).toBe(10);
  });
});

describe("a farm saved at night by the live game, phase 3", () => {
  const farm = upgradeFarm(SAVED_IN_P3_AT_NIGHT);
  const old = SAVED_IN_P3_AT_NIGHT;

  test("opens as version 10 in the middle of the same night, with its enemies and the plan for the rest", () => {
    const { day, phase, secondsLeft, slugs, slugsToCome, crows, crowsToCome, tonight, report, nextId, random } = old;
    expect(farm).toMatchObject({ version: 10, day, phase, secondsLeft, slugs, slugsToCome, crows, crowsToCome, tonight, report, nextId, random });
  });

  test("keeps each seat's own weapons, ammunition and can, and gives neither seat blueprints or gear", () => {
    expect(farm).toMatchObject({ weapons: old.weapons, byproducts: { ...old.byproducts, mushroom: 0 }, tech: old.tech, blueprints: [] });
    expect(farm.second).toEqual({ ...old.second, weapons: { ...old.second.weapons, wobbler: 0 }, byproducts: { ...old.second.byproducts, mushroom: 0 }, outfit: NO_OUTFIT, found: [], pocket: 0 });
    expect(farm.outfit).toEqual(NO_OUTFIT);
  });

  test("counts its night from the crops standing now and the one its report says was eaten", () => {
    expect(farm.book.night).toEqual({ ...NEW_NIGHT, crops: 4, lost: 1, swarm: true });
  });

  test("plays on through the rest of its night", () => {
    const later = run(testWorld({ farm, one: away, two: away }), 3);
    expect(later.farm).toMatchObject({ version: 10, phase: "night" });
    expect(later.farm.tonight?.countdown).toBeLessThan(old.tonight.countdown);
  });
});

describe("a farm saved by day by the live game, phase 4", () => {
  const farm = upgradeFarm(SAVED_IN_P4);
  const { version: _, ...old } = SAVED_IN_P4;

  test("opens as version 10 with everything it had", () => {
    expect(farm).toMatchObject({ ...old, version: 10 });
  });

  test("has lived through a night for every day before this one", () => {
    expect(farm.book.nights).toBe(old.day - 1);
  });

  test("gets a first, dated today, for every weapon, tech, piece of land, blueprint and gear either seat owns and everything standing", () => {
    const names = [
      ...["weapon.crossbow", "weapon.blunderbuss", "weapon.mortar", "tech.quickStove", "tech.turret", "tech.bigCan", "land.south"],
      ...["blueprint.watchman", "blueprint.rapid", "blueprint.sticky", "gear.light", "gear.medic", "built.wall", "built.shellWall", "built.turret"],
    ];

    expect(farm.book.firsts).toEqual(Object.fromEntries(names.map((name) => [name, old.day])));
  });

  test("counts nothing the save cannot prove", () => {
    const { nights, firsts, ...rest } = NEW_BOOK;

    expect(farm.book).toMatchObject(rest);
  });

  test("plays on, and reads back as it is once saved again", () => {
    expect(run(testWorld({ farm }), 0.1).farm.version).toBe(10);
    expect(upgradeFarm(JSON.parse(JSON.stringify(farm)))).toEqual(farm);
    expect(upgradeFarm(farm)).toBe(farm);
  });
});

describe("a farm saved in the middle of a night by the live game, phase 4", () => {
  const farm = upgradeFarm(SAVED_IN_P4_AT_NIGHT);
  const { version: _, ...old } = SAVED_IN_P4_AT_NIGHT;

  test("opens as version 10 in the same night, with its enemies and the plan for the rest", () => {
    expect(farm).toMatchObject({ ...old, version: 10 });
  });

  test("has not lived through this night yet, and counts it from the crops standing now and the one its report says was eaten", () => {
    expect(farm.book.nights).toBe(old.day - 1);
    expect(farm.book.night).toEqual({ ...NEW_NIGHT, crops: 4, lost: 1 });
    expect(farm.book.lastNight).toBeNull();
  });

  test("with nothing eaten yet, counts only the crops standing", () => {
    const whole = upgradeFarm({ ...SAVED_IN_P4_AT_NIGHT, report: { ...SAVED_IN_P4_AT_NIGHT.report, eaten: 0 } });

    expect(whole.book.night).toEqual({ ...NEW_NIGHT, crops: 3 });
  });

  test("with every crop already eaten, the night is no clean one on an empty field: all that stood is lost", () => {
    const bare = { ...SAVED_IN_P4_AT_NIGHT, tiles: SAVED_IN_P4_AT_NIGHT.tiles.map((tile) => ({ ...tile, crop: null })), report: { ...SAVED_IN_P4_AT_NIGHT.report, eaten: 4 } };

    const { night } = upgradeFarm(bare).book;

    expect(night).toEqual({ ...NEW_NIGHT, crops: 4, lost: 4 });
    expect(starsOf(night).field).toMatchObject({ earned: false, lost: 4 });
  });

  test("counts a trampled crop as lost too, as the morning does", () => {
    const trodden = upgradeFarm({ ...SAVED_IN_P4_AT_NIGHT, report: { ...SAVED_IN_P4_AT_NIGHT.report, eaten: 1, trampled: 2 } });

    expect(trodden.book.night).toEqual({ ...NEW_NIGHT, crops: 6, lost: 3 });
  });

  test("plays on to the morning, and the night it was saved in is counted once", () => {
    let world = testWorld({ farm, one: away, two: away });
    for (let tick = 0; tick < 200 * TICK_HZ && world.farm.phase === "night"; tick += 1) {
      const published = { ...world, events: [] };
      const next = stepWorld(published, 1 / TICK_HZ);
      world = { ...next, farm: { ...next.farm, book: count(next.farm.book, next.events, published.farm, next.farm) } };
    }

    expect(world.farm).toMatchObject({ phase: "morning", day: old.day + 1 });
    expect(world.farm.book.nights).toBe(old.day);
    expect(world.farm.book.lastNight).toMatchObject({ crops: 4, downs: 0 });
    expect(world.farm.book.lastNight?.lost).toBeGreaterThanOrEqual(1);
  });
});

test("a farm saved in the middle of a swarm night says so in its night, so the morning can say its slugs did not count", () => {
  const cut = { ...SAVED_IN_P4_AT_NIGHT, tonight: { ...SAVED_IN_P4_AT_NIGHT.tonight, kind: "swarm" } };

  expect(upgradeFarm(cut).book.night).toEqual({ ...NEW_NIGHT, crops: 4, lost: 1, swarm: true });
});

test("a farm saved by day counts no night, whatever its report still says of the last one", () => {
  const stale = upgradeFarm({ ...SAVED_IN_P4, report: { ...SAVED_IN_P4.report, eaten: 2, trampled: 1 } });

  expect(stale.book.night).toEqual(NEW_NIGHT);
});

test("an older farm gets its book too: a night for every day before this one", () => {
  expect(upgradeFarm(SAVED_IN_P3).book).toMatchObject({ nights: SAVED_IN_P3.day - 1, firsts: { "weapon.crossbow": SAVED_IN_P3.day, "built.turret": SAVED_IN_P3.day } });
  // Saved at night in milestone 3, it wakes up the next morning: that night is over.
  expect(upgradeFarm(SAVED_IN_M3).book.nights).toBe(SAVED_IN_M3.day);
});

describe.each([
  ["by day", SAVED_IN_P5],
  ["in the middle of a night", SAVED_IN_P5_AT_NIGHT],
])("a farm saved %s by the live game, phases 5 and 21", (_when, saved) => {
  const farm = upgradeFarm(saved);

  test("opens as version 10 with everything it had, its book included, and what phases 16 and 17 add empty", () => {
    const { weapons, second } = saved;
    const tech = { ...saved.tech, ...NO_NEW_TURRETS };
    expect(farm).toEqual({ ...saved, ...PHASE_16_START, ...PHASE_8_START, version: 10, tech, weapons: { ...weapons, wobbler: 0 }, second: { ...second, weapons: { ...second.weapons, wobbler: 0 }, found: [], pocket: 0 } });
  });

  test("has an empty list for each seat where the rare things it finds to wear go", () => {
    expect([farm.found, farm.second.found]).toEqual([[], []]);
  });

  test("keeps a crate that lies on the farm, and what each seat has found", () => {
    const crate = { id: 61, kind: "ribbonCrate", crop: "carrot", x: 3, z: 4 } as const;
    const found: Farm = { ...farm, finds: [crate], found: ["pegLeg"], second: { ...farm.second, found: ["plunger", "pegLeg"] } };

    expect(upgradeFarm(JSON.parse(JSON.stringify(found)))).toEqual(found);
  });

  test("has a zero for each seat where the Pink Wobbler's level goes, and still counts the night it is in", () => {
    expect([farm.weapons.wobbler, farm.second.weapons.wobbler]).toEqual([0, 0]);
    expect(farm.tonight && pestsOf(farm.tonight)).toBe(3);
  });

  test("keeps a Pink Wobbler that lies on the farm, and the level a seat has of it", () => {
    const drop = { id: 60, kind: "wobbler", crop: "carrot", x: 3, z: 4 } as const;
    const found: Farm = { ...farm, finds: [drop], weapons: { ...farm.weapons, wobbler: 2 } };

    expect(upgradeFarm(JSON.parse(JSON.stringify(found)))).toEqual(found);
  });

  test("has an empty tree for each seat, and nobody's Last stand is used up", () => {
    expect(farm.skills).toEqual([EMPTY_TREE, EMPTY_TREE]);
    expect(farm.stood).toEqual([]);
  });

  test("plays on, and reads back as it is once saved again", () => {
    expect(run(testWorld({ farm, one: away, two: away }), 1).farm).toMatchObject({ version: 10, phase: saved.phase });
    expect(upgradeFarm(JSON.parse(JSON.stringify(farm)))).toEqual(farm);
    expect(upgradeFarm(farm)).toBe(farm);
  });
});

describe.each([
  ["by day", SAVED_IN_P16],
  ["in the middle of a night", SAVED_IN_P16_AT_NIGHT],
])("a farm saved %s by phase 16, version 8", (_when, saved) => {
  const farm = upgradeFarm(saved);

  test("opens as version 10 with everything it had, and none of the three new kinds of turret", () => {
    expect(farm).toEqual({ ...saved, ...PHASE_8_START, version: 10, tech: { ...saved.tech, ...NO_NEW_TURRETS }, second: { ...saved.second, pocket: 0 } });
  });

  test("keeps every turret, sprinkler and wall, standing or in stock", () => {
    expect(farm.structures).toEqual(saved.structures);
    expect([farm.walls, farm.tech.turret, farm.tech.sprinkler]).toEqual([saved.walls, saved.tech.turret, saved.tech.sprinkler]);
  });

  test("plays on, and reads back as it is once saved again", () => {
    expect(run(testWorld({ farm, one: away, two: away }), 1).farm).toMatchObject({ version: 10, phase: saved.phase });
    expect(upgradeFarm(JSON.parse(JSON.stringify(farm)))).toEqual(farm);
    expect(upgradeFarm(farm)).toBe(farm);
  });
});

describe.each([
  ["by day", SAVED_IN_P17],
  ["in the middle of a night", SAVED_IN_P17_AT_NIGHT],
])("a farm saved %s by phase 17, version 9", (_when, saved) => {
  const farm = upgradeFarm(saved);

  test("opens as version 10 with everything it had, phase 8's lists empty, no golden seeds and no mushroom in either pocket", () => {
    expect(farm).toEqual({ ...saved, version: 10, moles: [], harvesters: [], goldenSeeds: { carrot: 0, tomato: 0, pumpkin: 0, mushroom: 0 }, pocket: 0, second: { ...saved.second, pocket: 0 } });
  });

  test("keeps no way in for harvester pests in a plan made before, and no thrower for a find: both are left out", () => {
    expect([...(farm.tonight?.waves ?? []).map(({ aside }) => aside), ...farm.finds.map(({ by }) => by)].filter((each) => each !== undefined)).toEqual([]);
  });

  test("plays on, and reads back as it is once saved again", () => {
    expect(run(testWorld({ farm, one: away, two: away }), 1).farm).toMatchObject({ version: 10, phase: saved.phase });
    expect(upgradeFarm(JSON.parse(JSON.stringify(farm)))).toEqual(farm);
    expect(upgradeFarm(farm)).toBe(farm);
  });
});

test("a turret keeps its make when the farm is opened", () => {
  const open = upgradeFarm(SAVED_IN_P16);
  const structures = open.structures.map((each) => (each.kind === "turret" ? { ...each, make: "mortar" } : each));

  const again = upgradeFarm(JSON.parse(JSON.stringify({ ...open, structures })));

  expect(again.structures).toEqual(structures);
  expect(structures.some((each) => "make" in each)).toBe(true);
});

test("a milestone 3 farm with more walls than the old cap of sixty keeps every one, standing where it still fits", () => {
  const walls = Array.from({ length: 16 * 17 }, (_, square) => ({ id: 500 + square, kind: "wall", square, hp: 100, cooldown: 0 }));

  const farm = upgradeFarm({ ...SAVED_IN_M3, phase: "day", secondsLeft: 100, slugs: [], crows: [], structures: walls, walls: 0 });

  const standing = farm.structures.filter(({ kind }) => kind === "wall").length;
  expect(standing).toBeGreaterThan(60);
  expect(standing + farm.walls).toBe(walls.length);
});

describe("the trees of a saved farm", () => {
  const { wind: _, ...older } = EMPTY_TREE.ranks;
  const reopened = (tree: unknown) => upgradeFarm({ ...newFarm(1), skills: [tree, EMPTY_TREE] }).skills;

  test("a rank or knack the game does not know is dropped, and the rest of the tree stays", () => {
    const tree = { ranks: { ...EMPTY_TREE.ranks, wind: 3, juggling: 2 }, knacks: ["moonwalk", "runAndGun"] };

    expect(reopened(tree)).toEqual([{ ranks: { ...EMPTY_TREE.ranks, wind: 3 }, knacks: ["runAndGun"] }, EMPTY_TREE]);
  });

  test("a rank the game has learned since starts at no steps", () => {
    expect(reopened({ ranks: { ...older, grit: 1 }, knacks: [] })).toEqual([{ ranks: { ...EMPTY_TREE.ranks, grit: 1 }, knacks: [] }, EMPTY_TREE]);
  });

  test("a tree whose names are all known is the very same one", () => {
    const farm = { ...newFarm(1), skills: [{ ranks: { ...EMPTY_TREE.ranks, wind: 3 }, knacks: ["runAndGun"] }, EMPTY_TREE] };

    expect(upgradeFarm(farm)).toBe(farm);
  });
});

describe("the rare things a saved farm has found", () => {
  test("one the game no longer knows is dropped from both seats, as a rank is, and the others stay", () => {
    const fresh = newFarm(1);
    const farm = { ...fresh, found: ["chickenSuit", "notAThing"], second: { ...fresh.second, found: ["gone"] } };

    const opened = upgradeFarm(farm);

    expect(opened.found).toEqual(["chickenSuit"]);
    expect(opened.second.found).toEqual([]);
  });

  test("a farm that knows all it found is the very same one", () => {
    const fresh = newFarm(1);
    const farm = { ...fresh, found: ["chickenSuit"], second: { ...fresh.second, found: ["unicornHorn"] } };

    expect(upgradeFarm(farm)).toBe(farm);
  });
});

test("only the east field starts overgrown", () => {
  const tiles = newFarm(1).tiles;
  tiles.forEach((tile, index) => { expect(tile.overgrown).toBe(zoneOfTile(index) === "east"); });
});

describe("a farm saved in phase 1", () => {
  const farm = upgradeFarm(SAVED_IN_P1);

  test("keeps everything it had, in the middle of its day", () => {
    const { day, phase, secondsLeft, money, crops, byproducts, order, crate, structures, walls, nextId, random } = SAVED_IN_P1;
    expect(farm).toMatchObject({ version: 10, day, phase, secondsLeft, money, crops, order, crate, structures, walls, nextId, random });
    expect(total(farm)).toEqual({ ...byproducts, mushroom: 0 });
    expect(farm.stoves[0]).toEqual(SAVED_IN_P1.stoves[0]);
  });

  test("gives neither seat weapon blueprints or gear", () => {
    expect([farm.outfit, farm.second.outfit, farm.blueprints]).toEqual([NO_OUTFIT, NO_OUTFIT, []]);
  });

  test("has no seeds of the new plants, no fine crops and nothing of phase 3 yet", () => {
    expect(farm.seeds).toEqual({ ...SAVED_IN_P1.seeds, marigold: 0, thornbush: 0, puffball: 0, mushroom: 0 });
    expect(farm.fine).toEqual(NO_FINE);
    expect(farm).toMatchObject({ compost: 0, branches: 0, crateBonus: 0, thorns: [], finds: [], pickers: [] });
  });

  test("keeps its crops growing on starting soil, still unjudged", () => {
    expect(farm.tiles).toHaveLength(TILE_COUNT);
    expect(farm.tiles[13]).toEqual({ ...EMPTY_TILE, crop: "tomato", grown: 3 });
    expect(farm.tiles[14]).toEqual({ ...EMPTY_TILE, crop: "pumpkin", grown: 1, watered: true });
    expect(farm.tiles[20]).toEqual(EMPTY_TILE);
  });

  test("plays on: the next tick of its day runs", () => {
    expect(run(testWorld({ farm }), 0.1).farm.version).toBe(10);
  });

  test("a current farm is read back as it is", () => {
    expect(upgradeFarm(farm)).toBe(farm);
  });
});

describe("a farm saved in milestone 3", () => {
  const farm = upgradeFarm(SAVED_IN_M3);

  test("keeps its day count, money, crops, weapons, tech and streak", () => {
    const { raises, streak, money, seeds, crops, byproducts, weapons, tech } = SAVED_IN_M3;
    expect(farm).toMatchObject({ version: 10, raises, streak, money, seeds, crops, weapons, tech });
    expect([farm.outfit, farm.second.outfit]).toEqual([NO_OUTFIT, NO_OUTFIT]);
    expect(total(farm)).toEqual({ ...byproducts, mushroom: 0 });
  });

  test("keeps its 24 tiles in plots A and B, and gets two empty plots more", () => {
    expect(farm.tiles).toHaveLength(TILE_COUNT);
    expect(farm.tiles[1]).toEqual({ ...EMPTY_TILE, ...SAVED_IN_M3.tiles[1] });
    // Saved at night: it went without water.
    expect(farm.tiles[7]).toEqual({ ...EMPTY_TILE, ...SAVED_IN_M3.tiles[7], dry: true });
    // Rested through the night it was saved in.
    expect(farm.tiles.slice(24).every((tile) => tile.crop === null && tile.soil === SOIL.start + SOIL.rest)).toBe(true);
  });

  test("saved at night, it wakes up the next morning with the night's growth and no enemies", () => {
    expect(farm).toMatchObject({ day: SAVED_IN_M3.day + 1, phase: "morning", secondsLeft: 0, slugs: [], crows: [] });
    expect(farm.tiles[0]).toMatchObject({ crop: "carrot", grown: 2, watered: false });
    expect(farm.order).toEqual(orderFor(SAVED_IN_M3.day + 1, SAVED_IN_M3.random)[0]);
  });

  test("keeps what is built where it may still stand, and puts the rest back in stock", () => {
    const byId = (id: number) => farm.structures.find((each) => each.id === id);

    expect(byId(40)?.square).toBe(squareAt({ x: -7.7, z: -7.1 }));
    expect(byId(41)).toBeUndefined();
    expect(farm.walls).toBe(SAVED_IN_M3.walls + 1);
    expect(byId(42)?.square).toBe(squareAt({ x: 6.3, z: -7.1 }));
    expect(byId(43)).toBeUndefined();
    expect(byId(44)?.square).toBe(squareAt(tileCenter(7)));
    expect(farm.tech).toEqual({ ...SAVED_IN_M3.tech, ...NO_NEW_TURRETS });
  });

  test("can be played on", () => {
    const ready = { ...away, ready: true };
    const later = run(testWorld({ farm, one: ready, two: ready }), 1);
    expect(later.farm.phase).toBe("day");
  });
});

test("a farm saved in the day keeps its day and its clock", () => {
  const farm = upgradeFarm({ ...SAVED_IN_M3, phase: "day", secondsLeft: 100, slugs: [], crows: [] });

  expect(farm).toMatchObject({ day: SAVED_IN_M3.day, phase: "day", secondsLeft: 100, order: SAVED_IN_M3.order });
  expect(farm.finds).toEqual([]);
  expect(farm.seeds).toEqual({ ...SAVED_IN_M3.seeds, marigold: 0, thornbush: 0, puffball: 0, mushroom: 0 });
});

test("a farm saved in milestone 1 keeps everything it had, and wakes up the next morning", () => {
  const farm = upgradeFarm(SAVED_IN_M1);

  expect(farm).toMatchObject({
    version: 10,
    day: 6,
    phase: "morning",
    seeds: { carrot: 7, tomato: 0, pumpkin: 0, mushroom: 0 },
    crops: { carrot: 9, tomato: 0, pumpkin: 0, mushroom: 0 },
    slugs: [],
  });
  expect(total(farm).carrot).toBeGreaterThanOrEqual(33);
  expect(farm.tiles[0]).toEqual({ ...EMPTY_TILE, ...SAVED_IN_M1.tiles[0] });
  expect(farm.tiles[1]).toMatchObject({ crop: "carrot", grown: 1, watered: false });
});

test("a farm saved in milestone 2 keeps its money, raises and streak, and starts with an empty workshop", () => {
  const farm = upgradeFarm(SAVED_IN_M2);

  expect(farm).toMatchObject({
    version: 10,
    day: SAVED_IN_M2.day + 1,
    money: SAVED_IN_M2.money,
    raises: SAVED_IN_M2.raises,
    streak: SAVED_IN_M2.streak,
    crops: SAVED_IN_M2.crops,
    weapons: { crossbow: 0, mortar: 0 },
    walls: 0,
    structures: [],
  });
});

test.each([SAVED_IN_M1, SAVED_IN_M2, SAVED_IN_M3, SAVED_IN_P1, SAVED_IN_P3, SAVED_IN_P4, SAVED_IN_P5, SAVED_IN_P16, SAVED_IN_P17])("a farm upgraded from version $version has everything a new one has, for both seats", (saved) => {
  const [farm, fresh] = [upgradeFarm(saved), newFarm(1)];

  expect(Object.keys(farm).sort()).toEqual(Object.keys(fresh).sort());
  expect(Object.keys(farm.second).sort()).toEqual(Object.keys(fresh.second).sort());
});

test.each(["morning", "day", "dusk", "night"])("a farm saved during the %s opens, saves, opens again and plays on", (phase) => {
  const saved = { ...SAVED_IN_M3, phase, secondsLeft: phase === "morning" ? 0 : 30 };

  const reopened = upgradeFarm(JSON.parse(JSON.stringify(upgradeFarm(saved))));

  expect(reopened).toEqual(upgradeFarm(saved));
  const ready = { ...away, ready: true };
  const later = run(testWorld({ farm: reopened, one: ready, two: ready }), 5);
  expect(later.farm.day).toBeGreaterThanOrEqual(SAVED_IN_M3.day);
});

test("a current farm is left exactly as it is", () => {
  const farm = newFarm(3);
  expect(upgradeFarm(farm)).toBe(farm);
});

test.each([[{ version: 109 }], [{}], [null], ["farm"]])("refuses to guess about %j", (saved) => {
  expect(() => upgradeFarm(saved)).toThrow("Unknown save version");
});

test("a real milestone 3 farm loses nothing it built: what no longer fits is back in stock", () => {
  const farm = upgradeFarm(BUILT_IN_M3);
  const count = (kind: Buildable) => farm.structures.filter((each) => each.kind === kind).length + inStock(farm, kind);

  expect(farm.tech).toEqual({ ...BUILT_IN_M3.tech, ...NO_NEW_TURRETS });
  expect(count("turret")).toBe(2);
  expect(inStock(farm, "turret")).toBe(2);
  expect(count("sprinkler")).toBe(1);
  expect(count("wall")).toBe(BUILT_IN_M3.walls + 1);
});

/** What the live game saves: version 4 with phase 2's blunderbuss and enemies, and one kit for the whole farm. */
const LIVE_V4 = { ...SAVED_IN_P1, weapons: { crossbow: 2, mortar: 1, blunderbuss: 1 }, patches: [], beetles: [], spitters: [], lobs: [] };
const halves = (counts: Omit<CropCounts, "mushroom">, round: (half: number) => number): CropCounts => ({
  ...NO_CROPS,
  carrot: round(counts.carrot / 2),
  tomato: round(counts.tomato / 2),
  pumpkin: round(counts.pumpkin / 2),
});

describe("weapons and ammunition saved as the whole farm's", () => {
  test.each([
    ["version 4, by day", LIVE_V4],
    ["version 4, at night", { ...LIVE_V4, phase: "night", secondsLeft: 30 }],
    ["version 3, by day", { ...SAVED_IN_M3, phase: "day", secondsLeft: 100, slugs: [], crows: [] }],
    ["version 3, at night", SAVED_IN_M3],
  ])("%s: both seats own the farm's weapons and levels, and share its ammunition, an odd one to the first seat", (_, saved) => {
    const farm = upgradeFarm(saved);

    expect(farm.version).toBe(10);
    expect(farm.weapons).toEqual({ blunderbuss: 0, ...saved.weapons, wobbler: 0 });
    expect(farm.second.weapons).toEqual(farm.weapons);
    expect(farm.tech).toEqual({ ...saved.tech, ...NO_NEW_TURRETS });
    expect(farm.second.bigCan).toBe(saved.tech.bigCan);
    expect(farm.byproducts).toEqual(halves(saved.byproducts, Math.ceil));
    expect(farm.second.byproducts).toEqual(halves(saved.byproducts, Math.floor));
  });
});

