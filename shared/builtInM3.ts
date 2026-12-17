/**
 * A farm saved by milestone 3 itself (the m3-defense rules), with two turrets just in front of its field, a wall and a sprinkler.
 * In the bigger world the turrets stand where the new plots are, so they no longer fit.
 */
export const BUILT_IN_M3 = {
  version: 3,
  day: 1,
  phase: "day",
  secondsLeft: 198.99999999999977,
  money: 4500,
  raises: 0,
  streak: 0,
  seeds: {
    carrot: 12,
    tomato: 0,
    pumpkin: 0,
  },
  crops: {
    carrot: 4,
    tomato: 0,
    pumpkin: 0,
  },
  byproducts: {
    carrot: 50,
    tomato: 0,
    pumpkin: 0,
  },
  order: {
    soup: 1,
    sauce: 0,
    pie: 0,
  },
  crate: {
    soup: 0,
    sauce: 0,
    pie: 0,
  },
  stoves: [null, null],
  tiles: [
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
    {
      crop: null,
      grown: 0,
      watered: false,
    },
  ],
  weapons: {
    crossbow: 0,
    mortar: 0,
  },
  tech: {
    bigCan: 0,
    quickStove: 0,
    sprinkler: 1,
    turret: 2,
  },
  walls: 0,
  structures: [
    {
      id: 1,
      kind: "turret",
      square: 212,
      hp: 0,
      cooldown: 0,
    },
    {
      id: 2,
      kind: "turret",
      square: 219,
      hp: 0,
      cooldown: 0,
    },
    {
      id: 3,
      kind: "wall",
      square: 216,
      hp: 100,
      cooldown: 0,
    },
    {
      id: 4,
      kind: "sprinkler",
      square: 151,
      hp: 0,
      cooldown: 0,
    },
  ],
  slugs: [],
  slugsToCome: 0,
  nextSlugIn: 0,
  crows: [],
  crowsToCome: 0,
  nextCrowIn: 0,
  report: {
    harvested: 0,
    eaten: 0,
    trampled: 0,
    burnt: 0,
    earned: 0,
    tips: 0,
    orderMet: null,
    raised: false,
  },
  nextId: 5,
  random: 1831565814,
} as const;
