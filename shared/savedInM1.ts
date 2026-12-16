/** Exactly what milestone 1 saved, written out by hand so it can never change along with the code. */
export const SAVED_IN_M1 = {
  version: 1,
  day: 5,
  phase: "night",
  secondsLeft: 61.5,
  seeds: 7,
  carrots: 9,
  ammo: 33,
  tiles: Array.from({ length: 24 }, (_, index) => ({ crop: index < 3 ? "carrot" : null, grown: index === 0 ? 2 : 0, watered: index === 1 })),
  slugs: [{ id: 12, x: 3, z: -4, hp: 15, eating: 0 }],
  slugsToCome: 4,
  nextSlugIn: 9.5,
  report: { harvested: 2, eaten: 1, trampled: 0 },
  nextId: 13,
  random: 987654,
};
