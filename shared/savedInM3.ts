/** Exactly what milestone 3 saved, written out by hand so it can never change along with the code. Saved in the middle of a night. */
export const SAVED_IN_M3 = {
  version: 3,
  day: 11,
  phase: "night",
  secondsLeft: 72.5,
  money: 418,
  raises: 3,
  streak: 2,
  seeds: { carrot: 6, tomato: 2, pumpkin: 1 },
  crops: { carrot: 7, tomato: 3, pumpkin: 2 },
  byproducts: { carrot: 64, tomato: 21, pumpkin: 9 },
  order: { soup: 1, sauce: 1, pie: 1 },
  crate: { soup: 0, sauce: 0, pie: 0 },
  stoves: [null, null],
  tiles: [
    { crop: "carrot", grown: 1, watered: true },
    { crop: "tomato", grown: 3, watered: false },
    { crop: "pumpkin", grown: 2, watered: true },
    ...Array.from({ length: 4 }, () => ({ crop: null, grown: 0, watered: false })),
    { crop: "carrot", grown: 0, watered: false },
    ...Array.from({ length: 16 }, () => ({ crop: null, grown: 0, watered: false })),
  ],
  weapons: { crossbow: 2, mortar: 1 },
  tech: { bigCan: 1, quickStove: 1, sprinkler: 1, turret: 2 },
  walls: 3,
  structures: [
    // Behind the field, west of the old well: still free ground.
    { id: 40, kind: "wall", square: 50, hp: 100, cooldown: 0 },
    // Where the well stands now.
    { id: 41, kind: "wall", square: 23, hp: 60, cooldown: 0 },
    { id: 42, kind: "turret", square: 60, hp: 0, cooldown: 0.4 },
    // On what is soil now.
    { id: 43, kind: "turret", square: 221, hp: 0, cooldown: 0 },
    // On tile 7 of the old field.
    { id: 44, kind: "sprinkler", square: 150, hp: 0, cooldown: 0 },
  ],
  slugs: [
    { id: 90, x: -7.5, z: -4, hp: 45, eating: 1.5, full: false, slowed: 0 },
    { id: 91, x: 4, z: 9, hp: 30, eating: 0, full: true, slowed: 1.2 },
  ],
  slugsToCome: 6,
  nextSlugIn: 3.25,
  crows: [{ id: 92, x: -2, z: 1.5, hp: 10, eating: 0, full: false, slowed: 0, height: 2.2, scared: 0 }],
  crowsToCome: 1,
  nextCrowIn: 20,
  report: { harvested: 9, eaten: 1, trampled: 0, burnt: 0, earned: 210, tips: 42, orderMet: true, raised: false },
  nextId: 93,
  random: 55555,
};
