import { SAVED_IN_P4 } from "./savedInP4";

/**
 * Exactly what phases 5 and 21 saved (version 7): phase 4's form, which never changes either, and the book, written out by hand
 * so it can never change along with the code. Saved in the middle of a day.
 */
export const SAVED_IN_P5 = {
  ...SAVED_IN_P4,
  version: 7,
  day: 13,
  book: {
    beaten: { slug: 96, crow: 21, spitter: 9, beetle: 4 },
    finished: { slug: 14, beetle: 2 },
    weakHits: { slug: 11, crow: 3 },
    picked: { carrot: { normal: 60, good: 12, golden: 1 }, tomato: { normal: 31, good: 4 } },
    served: { soup: 19, sauce: 11, stew: 2 },
    elites: { ironback: 1, queen: 1 },
    built: { wall: 14, shellWall: 1, turret: 1 },
    wrecked: { wall: 6 },
    nights: 12,
    cleanNights: 5,
    standingNights: 7,
    orders: 8,
    earned: 2140,
    lost: 23,
    revives: 6,
    perfectDodges: 17,
    flipped: 3,
    tipped: 5,
    threeStarNights: 3,
    firsts: {
      ...{ "weapon.crossbow": 2, "built.wall": 3, "picked.good": 3, "served.soup": 1, "blueprint.rapid": 5, "gear.light": 6, "land.south": 7 },
      ...{ "beaten.slug": 1, "beaten.crow": 3, "beaten.spitter": 4, "beaten.beetle": 5, "elite.ironback": 5, "elite.queen": 10 },
    },
    bests: { van: { value: 188, day: 11, was: 160 }, pests: { value: 22, day: 12, was: 19 }, crop: { value: 20, day: 9, was: 5, what: "carrot.golden" } },
    runs: { orders: 1, clean: 0, threeStar: 0 },
    night: { crops: 30, lost: 4, downs: 1, beaten: { slug: 15, crow: 4, spitter: 3 }, byPlayers: 16, skilled: 5 },
    lastNight: { crops: 30, lost: 4, downs: 1, beaten: { slug: 15, crow: 4, spitter: 3 }, byPlayers: 16, skilled: 5 },
  },
};

/** The same farm as the live game saved it in the middle of a night: a slug shot at and on its second try, a crow up in the air, and one wave to come. */
export const SAVED_IN_P5_AT_NIGHT = {
  ...SAVED_IN_P5,
  phase: "night",
  secondsLeft: 96,
  stoves: [null, null, null],
  finds: [],
  slugs: [
    {
      ...{ id: 55, x: -12, z: 2, hp: 41, maxHp: 112, act: "crawl", since: 1.5, angle: 0, temper: "bold", likes: "carrot", meal: 0 },
      ...{ foe: 1, foeUntil: 91.5, full: false, slowed: 0, poise: 3, sinceHit: 0.4, again: true },
    },
  ],
  slugsToCome: 1,
  crows: [{ id: 56, x: -2.5, z: 5.4, hp: 10, height: 4.5, act: "circle", since: 2.5, angle: -2.7, target: null, loot: null, scares: 0, full: false, slowed: 0 }],
  tonight: {
    kind: "pincer",
    waves: [
      { from: ["west", "south"], slugs: ["bold"], crows: 1, after: 0, squads: [] },
      { from: ["west"], slugs: ["shy"], crows: 0, after: 40, squads: [] },
    ],
    next: 1,
    countdown: 12,
  },
  report: { ...SAVED_IN_P5.report, earned: 95, tips: 19, orderMet: true, vanLeaves: 210, eaten: 1 },
  book: { ...SAVED_IN_P5.book, night: { crops: 4, lost: 1, downs: 0, beaten: { slug: 2 }, byPlayers: 2, skilled: 1 } },
  nextId: 57,
};
