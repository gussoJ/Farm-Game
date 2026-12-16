import { orderFor, sendVanOff, vanIsHere, welcomeVan } from "./economy";
import { nextRandom } from "./random";
import { COLD_STOVES, EMPTY_REPORT, EMPTY_TILE, type Farm, NO_DISHES, type Tile, total, type World } from "./state";
import {
  CROPS,
  DAY_SECONDS,
  DUSK_SECONDS,
  FREE_SEEDS,
  MORNING_AMMO_MARGIN,
  NIGHT_BASE_SLUGS,
  NIGHT_MAX_SLUGS,
  NIGHT_SECONDS,
  NIGHT_MIN_SLUGS,
  NIGHT_SLUGS_PER_CROP,
  NIGHT_SLUGS_PER_DAY,
  PLAYER_MAX_HP,
  SHOOTER,
  SLUG,
} from "./tuning";

/** The most slugs a night can bring. */
export function slugsForNight(day: number): number {
  return Math.min(NIGHT_MAX_SLUGS, NIGHT_BASE_SLUGS + NIGHT_SLUGS_PER_DAY * (day - 1));
}

/** How many slugs tonight's field attracts. A farm that is struggling gets a night it can handle. */
function slugsTonight({ day, tiles }: Farm): number {
  const planted = tiles.filter((tile) => tile.crop).length;
  return Math.min(slugsForNight(day), Math.max(NIGHT_MIN_SLUGS, Math.floor(planted * NIGHT_SLUGS_PER_CROP)));
}

function ammoForNight(day: number): number {
  return Math.ceil(((slugsForNight(day) * SLUG.hp) / SHOOTER.damage) * MORNING_AMMO_MARGIN);
}

export function startDayIfReady(world: World): World {
  if (!world.players.every((player) => player.ready)) return world;
  return {
    ...world,
    farm: { ...world.farm, phase: "day", secondsLeft: DAY_SECONDS, report: EMPTY_REPORT, crate: NO_DISHES },
    players: world.players.map((player) => ({ ...player, ready: false })),
  };
}

function overnight(tile: Tile): Tile {
  if (!tile.crop || !tile.watered) return tile;
  return { ...tile, grown: Math.min(tile.grown + 1, CROPS[tile.crop].days), watered: false };
}

/** Empties up to `count` random planted tiles. */
function trample(farm: Farm, count: number): Farm {
  const planted = farm.tiles.flatMap((tile, index) => (tile.crop ? [index] : []));
  if (count === 0 || planted.length === 0) return farm;
  const [value, random] = nextRandom(farm.random);
  const unlucky = planted[Math.floor(value * planted.length)];
  const tiles = farm.tiles.map((tile, index) => (index === unlucky ? EMPTY_TILE : tile));
  const report = { ...farm.report, trampled: farm.report.trampled + 1 };
  return trample({ ...farm, random, tiles, report }, count - 1);
}

/** Dawn. The farm is never lost: a bad night only costs crops. */
export function endNight(world: World, cropsTrampled: number): World {
  const planted = world.farm.tiles.filter((tile) => tile.crop).length;
  const farm = trample(world.farm, Math.min(cropsTrampled, Math.floor(planted / 2)));
  const [order, random] = orderFor(farm.day + 1, farm.random);
  const missingAmmo = Math.max(0, ammoForNight(farm.day + 1) - total(farm.byproducts));
  return {
    ...world,
    farm: {
      ...farm,
      day: farm.day + 1,
      phase: "morning",
      secondsLeft: 0,
      tiles: farm.tiles.map(overnight),
      slugs: [],
      slugsToCome: 0,
      seeds: { ...farm.seeds, carrot: Math.max(farm.seeds.carrot, FREE_SEEDS) },
      byproducts: { ...farm.byproducts, carrot: farm.byproducts.carrot + missingAmmo },
      order,
      random,
    },
    players: world.players.map((player) => ({
      ...player,
      hp: PLAYER_MAX_HP,
      revive: 0,
      reviving: false,
      firing: false,
      tapped: false,
      ready: false,
    })),
    shots: [],
  };
}

/** The day is over: the van leaves, and whatever is still in the kitchen is gone. */
function endDay(world: World): World {
  const settled = sendVanOff(world);
  return {
    ...settled,
    farm: { ...settled.farm, phase: "dusk", secondsLeft: DUSK_SECONDS, stoves: COLD_STOVES, crate: NO_DISHES },
    players: settled.players.map((player) => ({ ...player, carrying: null, chopping: null })),
  };
}

export function stepClock(world: World, seconds: number): World {
  const { farm } = world;
  const secondsLeft = farm.secondsLeft - seconds;
  if (secondsLeft > 0) {
    const later = { ...world, farm: { ...farm, secondsLeft } };
    return !vanIsHere(farm) && vanIsHere(later.farm) ? welcomeVan(later) : later;
  }
  switch (farm.phase) {
    case "day":
      return endDay(world);
    case "dusk":
      return {
        ...world,
        farm: {
          ...farm,
          phase: "night",
          secondsLeft: NIGHT_SECONDS,
          slugsToCome: slugsTonight(farm),
          nextSlugIn: 0,
        },
      };
    case "night":
      return endNight(world, 0);
    case "morning":
      return world;
  }
}
