import { expect, test } from "vitest";
import { NEW_BOOK } from "./book";
import { BLUEPRINTS, CROPS, DEFENSES, DISH_FROM_DAY, DISHES, GEAR, LAND, TECH, UNLOCK_PACE } from "./tuning";
import { floodFrom, isMet, quietFrom, type Unlock, UNLOCKS } from "./unlocks";

const row = (day: number, changes: Partial<Unlock> = {}): Unlock => ({ id: `pest.day${day}`, kind: "pest", day, phase: 5, ...changes });

test("no six farm days in a row bring nothing new, up to the last day", () => {
  expect(quietFrom(UNLOCKS)).toBeNull();
});

test("six days with nothing new are found, and where they start", () => {
  expect(quietFrom([row(1), row(8), row(12)])).toBe(2);
  expect(quietFrom([row(1), row(7), row(12)], 12)).toBeNull();
  expect(quietFrom([row(1), row(6)])).toBe(7);
  expect(quietFrom([row(1), row(6), row(13)], 13)).toBe(7);
});

test("no three farm days in a row bring more than two new things", () => {
  expect(floodFrom(UNLOCKS)).toBeNull();
});

test("three new things within three days are found, shop stock and what phases 1 to 4 brought not counted", () => {
  expect(floodFrom([row(4), row(5), row(6), row(9)])).toBe(4);
  expect(floodFrom([row(4), row(5), row(7)])).toBeNull();
  expect(floodFrom([row(4), row(5), row(6, { stock: true })])).toBeNull();
  expect(floodFrom([row(4), row(5), row(6, { phase: 4 })])).toBeNull();
});

test("the skill tree is one row, met on round 2 when the first point comes, and its knacks are none", () => {
  const rows = UNLOCKS.filter(({ kind }) => kind === "skill");

  expect(rows).toEqual([{ id: "skill.tree", kind: "skill", day: 2, phase: 16 }]);
  expect(isMet(rows[0] as Unlock, NEW_BOOK, 1)).toBe(false);
  expect(isMet(rows[0] as Unlock, NEW_BOOK, 2)).toBe(true);
});

test("only what the shop sells and phase 8's pests come after round 12: a pest or a dish put later by mistake is found", () => {
  expect(UNLOCKS.filter(({ day, stock, phase }) => day > 12 && !stock && phase !== 8).map(({ id }) => id)).toEqual([]);
});

test("every row has a name of its own, a day from 1 to the last day and the number of a phase that is built", () => {
  const ids = UNLOCKS.map(({ id }) => id);

  expect(new Set(ids).size).toBe(ids.length);
  for (const { id, kind, day, phase } of UNLOCKS) {
    expect(id.startsWith(`${kind}.`), id).toBe(true);
    expect(day >= 1 && day <= UNLOCK_PACE.lastDay, id).toBe(true);
    expect([1, 2, 3, 4, 8, 16, 17], id).toContain(phase);
  }
});

test("phase 8's pests and its dig night have their rounds, and the gold sack and the dig night what opens them", () => {
  const rows = UNLOCKS.filter(({ phase }) => phase === 8);

  expect(rows).toEqual([
    { id: "pest.mole", kind: "pest", day: 9, phase: 8, first: "beaten.mole" },
    { id: "pest.harvester", kind: "pest", day: 18, phase: 8, first: "beaten.harvester" },
    { id: "pest.loaded", kind: "pest", day: 26, phase: 8, first: "beaten.loaded", openedBy: "beaten.harvester" },
    { id: "pest.bloated", kind: "pest", day: 28, phase: 8, first: "beaten.bloated" },
    { id: "night.dig", kind: "night", day: 22, phase: 8, openedBy: "beaten.mole" },
  ]);
  expect(UNLOCK_PACE.lastDay).toBe(28);
});

test("a dig night is not met by its round alone: a mole must have been beaten", () => {
  const dig = UNLOCKS.find(({ id }) => id === "night.dig");
  if (!dig) throw new Error("row missing");

  expect(isMet(dig, NEW_BOOK, 25)).toBe(false);
  expect(isMet(dig, { ...NEW_BOOK, firsts: { "beaten.mole": 9 } }, 21)).toBe(false);
  expect(isMet(dig, { ...NEW_BOOK, firsts: { "beaten.mole": 9 } }, 22)).toBe(true);
});

test("the three kinds of turret phase 17 sells are shop stock from the rounds the shop sells them, and what it always sold from the first", () => {
  const tech = (name: string) => UNLOCKS.find(({ id }) => id === `tech.${name}`);

  expect(tech("mortarTurret")).toEqual({ id: "tech.mortarTurret", kind: "tech", day: 11, phase: 17, stock: true, first: "tech.mortarTurret" });
  expect(tech("boltThrower")).toMatchObject({ day: 14, phase: 17, stock: true });
  expect(tech("crowRattle")).toMatchObject({ day: 18, phase: 17, stock: true });
  expect(tech("turret")).toEqual({ id: "tech.turret", kind: "tech", day: 1, phase: 1, stock: true, first: "tech.turret" });
});

test("the table follows the rules' own days and lists what the shop sells as stock", () => {
  expect(UNLOCKS.find(({ id }) => id === "dish.feast")).toMatchObject({ day: DISH_FROM_DAY.feast, first: "served.feast" });
  expect(UNLOCKS.find(({ id }) => id === "elite.queen")).toMatchObject({ day: 10, first: "elite.queen" });
  expect(UNLOCKS.filter(({ kind }) => kind === "blueprint")).toHaveLength(Object.keys(BLUEPRINTS).length);
  expect(UNLOCKS.filter(({ kind }) => kind === "blueprint").every(({ stock }) => stock)).toBe(true);
});

test("every crop, plant, dish, tech, piece of land, blueprint and gear in the rules has its row", () => {
  const ids = new Set(UNLOCKS.map(({ id }) => id));
  const tables = { crop: CROPS, plant: DEFENSES, dish: DISHES, tech: TECH, land: LAND, blueprint: BLUEPRINTS, gear: GEAR };
  const wanted = Object.entries(tables).flatMap(([kind, table]) => Object.keys(table).map((id) => `${kind}.${id}`));

  expect(wanted.filter((id) => !ids.has(id as Unlock["id"]))).toEqual([]);
});

test("mushrooms are met once the woodland is bought, the crops the shop sells from the first day", () => {
  const crop = (name: string) => UNLOCKS.find(({ id }) => id === `crop.${name}`);
  const [carrot, mushroom] = [crop("carrot"), crop("mushroom")];
  if (!carrot || !mushroom) throw new Error("rows missing");

  expect(isMet(carrot, NEW_BOOK, 1)).toBe(true);
  expect(isMet(mushroom, NEW_BOOK, 30)).toBe(false);
  expect(isMet(mushroom, { ...NEW_BOOK, firsts: { "land.west": 8 } }, 8)).toBe(true);
});

test("a row with a first is met once that first is written down, any other from its day on", () => {
  const crow = UNLOCKS.find(({ id }) => id === "pest.crow");
  const squads = UNLOCKS.find(({ id }) => id === "squad.squads");
  if (!crow || !squads) throw new Error("rows missing");

  expect(isMet(crow, NEW_BOOK, 9)).toBe(false);
  expect(isMet(crow, { ...NEW_BOOK, firsts: { "beaten.crow": 3 } }, 9)).toBe(true);
  expect(isMet(squads, NEW_BOOK, squads.day - 1)).toBe(false);
  expect(isMet(squads, NEW_BOOK, squads.day)).toBe(true);
});
