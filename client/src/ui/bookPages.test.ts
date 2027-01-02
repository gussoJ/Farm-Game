import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { type Book, NEW_BOOK } from "../../../shared/book";
import { RARES } from "../../../shared/looks";
import { UNLOCKS } from "../../../shared/unlocks";
import { BOOK_PAGE, COMES, ELITE_REWARD } from "../../../shared/tuning";
import { DROP_ICONS } from "../names";
import { entriesOf, LISTED, NEXT_SHOWN, openedBy, PAGE_FIRSTS, rareEntry, rareThings, type Row } from "./bookPages";

const book = (more: Partial<Book>): Book => ({ ...NEW_BOOK, ...more });
const named = (entries: ReturnType<typeof entriesOf>, name: string) => entries.find((each) => each.name === name);

describe("a pest's page in the book", () => {
  test("has its picture, its first-meeting line, its weak point, what it leaves and how many were beaten", () => {
    const pests = entriesOf(["pest", "elite"], book({ firsts: { "beaten.slug": 1 }, beaten: { slug: 12 }, finished: { slug: 2 }, weakHits: { slug: 1 } }), 3);

    expect(pests[0]).toEqual({
      icon: "slug",
      name: "Slug",
      lines: ["Lunges when it rears up", "Weak point: flat on the ground after a lunge", "Leaves slime when beaten with skill", "12 beaten, 3 of them with skill", "13 more finish the page"],
      stamp: null,
      opened: null,
    });
  });

  test(`is finished at ${BOOK_PAGE.beaten} beaten and one with skill, and says what is still missing`, () => {
    const last = (beaten: number, weak: number) => {
      const slug = entriesOf(["pest"], book({ firsts: { "beaten.slug": 1 }, beaten: { slug: beaten }, weakHits: { slug: weak } }), 3)[0];
      return [slug?.lines.at(-1), slug?.stamp];
    };

    expect(last(25, 1)).toEqual(["25 beaten, 1 of them with skill", "Finished"]);
    expect(last(24, 1)).toEqual(["1 more finishes the page", null]);
    expect(last(40, 0)).toEqual(["One beaten with skill finishes the page", null]);
    expect(last(3, 0)).toEqual(["22 more, one of them with skill, finish the page", null]);
  });

  test("of an elite says how often it was beaten and what that pays", () => {
    const pests = entriesOf(["pest", "elite"], book({ firsts: { "elite.ironback": 5, "elite.queen": 10 }, elites: { ironback: 2, queen: 1 } }), 11);

    expect(named(pests, "Old Ironback")).toEqual({
      icon: "ironback",
      name: "Old Ironback",
      lines: ["Charges three times. Its back is soft", "Weak point: its back, and its belly once it is flipped", `Pays ${ELITE_REWARD.money} when beaten`, "Beaten twice"],
      stamp: null,
      opened: null,
    });
    expect(named(pests, "The Magpie Queen")?.lines.at(-1)).toBe("Beaten once");
  });
});

describe("the pages of phase 8's pests", () => {
  const rows = UNLOCKS.filter(({ phase, kind }) => phase === 8 && kind === "pest");

  test("are not in the book, not even as shapes, while no night brings them", () => {
    const missing = UNLOCKS.filter((row) => !LISTED.includes(row)).map(({ id }) => id);

    expect(missing).toEqual(UNLOCKS.filter(({ phase, id }) => phase === 8 && !COMES[id.split(".")[1] as keyof typeof COMES]).map(({ id }) => id));
  });

  test("have their first-meeting lines, but for the mole's blink, and say what opens a gold sack", () => {
    const met = book({ firsts: { "beaten.mole": 9, "beaten.harvester": 18, "beaten.loaded": 27, "beaten.bloated": 29 }, beaten: { mole: 2, harvester: 3, slug: 90 } });
    const pages = entriesOf(["pest"], met, 30, rows);

    expect(pages.map(({ name, lines }) => [name, lines[0]])).toEqual([
      ["Mole", "Hit it when it blinks"],
      ["Harvester", "Stop it before it gets out"],
      ["Gold sack", "Do not let it leave"],
      ["Bloated slug", "Pop it among the others"],
    ]);
    expect(pages[0]?.lines).toContain("2 beaten, 0 of them with skill");
    expect(pages[2]).toMatchObject({ opened: "Opened by beating a harvester", stamp: null });
    expect(pages[2]?.lines).toContain("Turrets leave it to you. It holds 2 of what you have least of");
    expect(pages[3]?.lines).toContain("First beaten on day 29");
  });
});

describe("what the book shows of things not met", () => {
  const PESTS = ["slug", "crow", "beetle", "spitter", "slug", "crow"] as const;
  const rows: readonly Row[] = [3, 1, 2, 6, 5, 4].map((day, index) => ({ id: `pest.${PESTS[index] ?? "slug"}`, kind: "pest", day, phase: 9, first: "beaten.slug" }));

  test("is a shape without a name", () => {
    expect(entriesOf(["pest"], book({}), 1)[0]).toEqual({ icon: "slug", name: null, lines: [], stamp: null, opened: null });
  });

  test("is only the next few, the soonest first", () => {
    const shown = entriesOf(["pest"], book({}), 1, rows);

    expect(shown).toHaveLength(NEXT_SHOWN);
    expect(shown.map(({ icon, name }) => [icon, name])).toEqual([["crow", null], ["beetle", null], ["slug", null]]);
    expect(entriesOf(["dish"], book({}), 1).map(({ icon }) => icon)).toEqual(["soup", "skillet", "stew"]);
  });

  test("comes after everything that was met", () => {
    const pests = entriesOf(["pest", "elite"], book({ firsts: { "beaten.beetle": 4, "beaten.slug": 1 } }), 4);

    expect(pests.map(({ name }) => name)).toEqual(["Slug", "Beetle", null, null, null]);
  });

  test("says what opens it, when something the pair does opens it", () => {
    const row: Row = { id: "dish.soup", kind: "dish", day: 30, phase: 8, first: "served.soup", openedBy: "elite.ironback" };

    expect(entriesOf(["dish"], book({}), 1, [row])[0]?.opened).toBe("Opened by beating Old Ironback");
    expect(entriesOf(["dish"], book({ firsts: { "served.soup": 31 } }), 31, [row])[0]?.opened).toBe("Opened by beating Old Ironback");
  });

  test("names every kind of first in plain words", () => {
    expect((["beaten.slug", "elite.queen", "served.pie", "picked.golden", "land.south"] as const).map(openedBy)).toEqual([
      "Opened by beating a slug",
      "Opened by beating the Magpie Queen",
      "Opened by selling a Pumpkin Pie",
      "Opened by picking a golden crop",
      "Opened by buying the South Paddock",
    ]);
    expect((["blueprint.twinBolts", "built.shellWall", "weapon.mortar", "tech.quickStove", "gear.light"] as const).map(openedBy)).toEqual([
      "Opened by buying Twin Bolts",
      "Opened by building a Shell Wall",
      "Opened by making a Tomato Mortar",
      "Opened by buying a Quick Stove",
      "Opened by buying Light Boots",
    ]);
  });
});

describe("a kind of turret's page in the book", () => {
  test("says what it is for, what it cannot do, how many were built and since when it is the farm's", () => {
    const owned = entriesOf(["tech"], book({ firsts: { "tech.mortarTurret": 12 }, built: { mortarTurret: 3, turret: 9 } }), 12);

    expect(named(owned, "Mortar Turret")).toEqual({
      icon: "mortarTurret",
      name: "Mortar Turret",
      lines: ["Shells a pack of 3 or more.", "Cannot aim at crows, or closer than 3 m.", "3 built", "Yours since day 12"],
      stamp: null,
      opened: null,
    });
    expect(existsSync("client/public/assets/icons/mortarTurret.png")).toBe(true);
  });

  test("says so while none of a kind bought has been set down", () => {
    const owned = entriesOf(["tech"], book({ firsts: { "tech.crowRattle": 18 } }), 18);

    expect(named(owned, "Crow Rattle")?.lines.slice(2)).toEqual(["None built yet", "Yours since day 18"]);
  });

  test("is there for each of the four kinds, each a shape until its first is bought, and is news on Field and kitchen", () => {
    const all = entriesOf(["tech"], book({ firsts: { "tech.turret": 5, "tech.mortarTurret": 11, "tech.boltThrower": 14, "tech.crowRattle": 18 } }), 18);

    expect(all.map(({ name }) => name)).toEqual(["Scarecrow Turret", "Mortar Turret", "Bolt Thrower", "Crow Rattle"]);
    expect(entriesOf(["tech"], book({}), 1).map(({ icon, name }) => [icon, name])).toEqual([["turret", null], ["mortarTurret", null], ["boltThrower", null]]);
    expect(PAGE_FIRSTS.get("tech.boltThrower")).toBe("field");
  });

  test("is not there for the can, the stove or the sprinkler: the shop's row says all there is to them", () => {
    const owned = entriesOf(["tech"], book({ firsts: { "tech.bigCan": 2, "tech.quickStove": 3, "tech.sprinkler": 4 } }), 5);

    expect(owned.filter(({ name }) => name !== null)).toEqual([]);
    expect(["tech.bigCan", "tech.quickStove", "tech.sprinkler"].map((first) => PAGE_FIRSTS.has(first))).toEqual([false, false, false]);
  });
});

describe("the thing that only drops", () => {
  test("is a grey shape from the first day, and no row of the unlock table", () => {
    expect(rareEntry(book({}))).toEqual({ icon: "wobbler", name: null, lines: [], stamp: null, opened: null });
    expect(UNLOCKS.some(({ id }) => id.endsWith(".wobbler"))).toBe(false);
    expect(existsSync("client/public/assets/icons/wobbler.png")).toBe(true);
  });

  test("has its page once either player has found one, and is news on that page's tab", () => {
    expect(rareEntry(book({ firsts: { "weapon.wobbler": 9 } }))).toEqual({
      icon: "wobbler",
      name: "Pink Wobbler",
      lines: ["Swing it, and it hits everything close in front.", "Another makes its finder's better, up to level 3.", "First found on day 9"],
      stamp: null,
      opened: null,
    });
    expect(PAGE_FIRSTS.get("weapon.wobbler")).toBe("field");
  });
});

describe("the rare things to wear", () => {
  test("stand in the book once either player found them, by name and picture, in the order of their finding", () => {
    const things = rareThings(book({ firsts: { "found.pegLeg": 7, "beaten.slug": 7, "found.chickenSuit": 12 } }));

    expect(things).toEqual([
      { icon: "pegLeg", name: "Pink peg leg", lines: ["First found on day 7"], stamp: null, opened: null },
      { icon: "chickenSuit", name: "Chicken suit", lines: ["First found on day 12"], stamp: null, opened: null },
    ]);
    expect(rareThings(book({}))).toEqual([]);
  });

  test("have a picture each, and so has the crate they come in: none borrows the ordinary crate's or the Pink Wobbler's", () => {
    const things = rareThings(book({ firsts: Object.fromEntries(RARES.map((id, day) => [`found.${id}`, day + 1])) }));
    const icons = [...things.map(({ icon }) => icon), DROP_ICONS.ribbonCrate];

    expect(new Set(icons).size).toBe(RARES.length + 1);
    expect(icons.filter((icon) => icon === "crate" || icon === "wobbler")).toEqual([]);
    for (const icon of icons) expect(existsSync(`client/public/assets/icons/${icon}.png`), icon).toBe(true);
  });

  test("are no rows of the unlock table, and each is news on that tab the first time", () => {
    for (const id of RARES) {
      expect(UNLOCKS.some((row) => row.first === `found.${id}` || row.id.endsWith(`.${id}`))).toBe(false);
      expect(PAGE_FIRSTS.get(`found.${id}`)).toBe("field");
    }
  });
});

describe("the book's field and kitchen page", () => {
  test("lists each crop with its days, the neighbor it likes and the qualities picked", () => {
    const crops = entriesOf(["crop"], book({ firsts: { "land.west": 2 }, picked: { carrot: { normal: 9, good: 4, golden: 1 }, tomato: { normal: 3 }, pumpkin: { golden: 1 } } }), 2);

    expect(crops.map(({ name, lines }) => [name, ...lines])).toEqual([
      ["Carrots", "Ripe in 2 days", "Like tomatoes beside them", "14 picked, 4 good and 1 golden"],
      ["Tomatoes", "Ripe in 3 days", "Like marigolds beside them", "3 picked"],
      ["Pumpkins", "Ripe in 4 days", "Like carrots beside them", "1 picked, 1 golden"],
      ["Mushrooms", "Ripe in 2 days", "Like pumpkins beside them", "None picked yet"],
    ]);
  });

  test("mushrooms are a grey shape until the woodland is bought", () => {
    const crops = entriesOf(["crop"], book({}), 1);

    expect(crops.map(({ name }) => name)).toEqual(["Carrots", "Tomatoes", "Pumpkins", null]);
  });

  test("lists each dish sold with what it takes, what it pays and how many the van took", () => {
    const dishes = entriesOf(["dish"], book({ firsts: { "served.pie": 4 }, served: { pie: 7 } }), 5);

    expect(dishes[0]).toEqual({ icon: "pie", name: "Pumpkin Pie", lines: ["Takes 1 pumpkin and 1 carrot", "Pays 60", "7 sold"], stamp: null, opened: null });
  });

  test("lists the blueprints and gear the farm owns, with what each does and since when", () => {
    const owned = entriesOf(["blueprint", "gear"], book({ firsts: { "blueprint.bigPot": 6, "gear.light": 8 } }), 9);

    expect(owned.slice(0, 2)).toEqual([
      { icon: "blueprint-bigPot", name: "Big Pot", lines: ["For the Kitchen", "A stove cooks two of a dish together.", "Yours since day 6"], stamp: null, opened: null },
      { icon: "boots-light", name: "Light Boots", lines: ["Walk 8% faster.", "Yours since day 8"], stamp: null, opened: null },
    ]);
    expect(owned).toHaveLength(2 + NEXT_SHOWN);
  });

  test("shows shapes of different kinds when several things can be met from the same day", () => {
    expect(entriesOf(["blueprint", "gear"], book({}), 1).map(({ icon }) => icon)).toEqual(["blueprint-twinBolts", "boots-light", "blueprint-barbed"]);
  });

  test("has one of the game's own icons for every entry the table can bring", () => {
    const kinds = ["pest", "elite", "crop", "dish", "blueprint", "gear"] as const;
    const shapes = kinds.flatMap((kind) => entriesOf([kind], book({}), 0, LISTED.filter((row) => row.kind === kind).map((row) => ({ ...row, day: 1 })), Infinity));

    expect(shapes.length).toBe(LISTED.filter(({ kind }) => (kinds as readonly string[]).includes(kind)).length);
    for (const { icon } of shapes) expect(existsSync(`client/public/assets/icons/${icon}.png`), icon).toBe(true);
  });
});
