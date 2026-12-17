import { orderFor, sendVanOff, vanIsHere, welcomeVan } from "./economy";
import { nextArrival } from "./enemies";
import { nextRandom } from "./random";
import { COLD_STOVES, EMPTY_REPORT, EMPTY_TILE, type Farm, NO_DISHES, type Tile, total, type World } from "./state";
import { sprinkle, techTier } from "./tech";
import {
  CROPS,
  CROW,
  CROWS_FROM_DAY,
  DAWN_AFTER_LAST,
  DAY_SECONDS,
  DAYS_PER_EXTRA_CROW,
  DAYS_PER_EXTRA_IN_WAVE,
  DUSK_SECONDS,
  FREE_SEEDS,
  MAX_SLUG_WAVE,
  MORNING_AMMO_MARGIN,
  NIGHT_BASE_SLUGS,
  NIGHT_CROW_SHARE,
  NIGHT_DAYS_PER_TIER,
  NIGHT_ENEMIES_PER_CROP,
  NIGHT_MAX_CROWS,
  NIGHT_MAX_SLUGS,
  NIGHT_MIN_ENEMIES,
  NIGHT_SECONDS,
  NIGHT_SLUGS_PER_DAY,
  PLAYER_MAX_HP,
  SHOOTER,
  SLUG,
} from "./tuning";

/** Better tools attract tougher nights: having tech counts as a few more days. */
function nightLevel(farm: Pick<Farm, "day" | "tech">): number {
  return farm.day + techTier(farm) * NIGHT_DAYS_PER_TIER;
}

/** Health of the slugs that come tonight. */
export function slugHp(farm: Pick<Farm, "day" | "tech">): number {
  return Math.min(SLUG.maxHp, SLUG.hp + SLUG.hpPerDay * (nightLevel(farm) - 1));
}

/** Meters per second of the slugs that come tonight. */
export function slugSpeed(farm: Pick<Farm, "day" | "tech">): number {
  return Math.min(SLUG.maxSpeed, SLUG.speed + SLUG.speedPerDay * (nightLevel(farm) - 1));
}

/** How many slugs arrive at about the same time tonight. */
export function slugWave(farm: Pick<Farm, "day" | "tech">): number {
  return Math.min(MAX_SLUG_WAVE, 1 + Math.floor((nightLevel(farm) - 1) / DAYS_PER_EXTRA_IN_WAVE));
}

export interface Enemies {
  readonly slugs: number;
  readonly crows: number;
}

/** Who comes tonight, given how many crops are planted. A farm that is struggling gets a night it can handle. */
export function enemiesTonight(farm: Pick<Farm, "day" | "tech">, planted: number): Enemies {
  const level = nightLevel(farm);
  const hungry = Math.max(NIGHT_MIN_ENEMIES, Math.floor(planted * NIGHT_ENEMIES_PER_CROP));
  const mostCrows = farm.day < CROWS_FROM_DAY ? 0 : 1 + Math.floor((level - CROWS_FROM_DAY) / DAYS_PER_EXTRA_CROW);
  const crows = Math.min(mostCrows, NIGHT_MAX_CROWS, Math.max(1, Math.floor(hungry * NIGHT_CROW_SHARE)));
  const mostSlugs = Math.min(NIGHT_MAX_SLUGS, NIGHT_BASE_SLUGS + NIGHT_SLUGS_PER_DAY * (level - 1));
  return { slugs: Math.min(mostSlugs, hungry - crows), crows };
}

/** Enough for the busiest night this farm could have, with a full field. */
function ammoForNight(farm: Farm): number {
  const { slugs, crows } = enemiesTonight(farm, farm.tiles.length);
  const hits = slugs * Math.ceil(slugHp(farm) / SHOOTER.damage) + crows * Math.ceil(CROW.hp / SHOOTER.damage);
  return Math.ceil(hits * MORNING_AMMO_MARGIN);
}

export function startDayIfReady(world: World): World {
  if (!world.players.every((player) => player.ready)) return world;
  const { farm, events } = sprinkle(world.farm);
  return {
    ...world,
    farm: { ...farm, phase: "day", secondsLeft: DAY_SECONDS, report: EMPTY_REPORT, crate: NO_DISHES },
    players: world.players.map((player) => ({ ...player, ready: false })),
    events: [...world.events, ...events],
  };
}

function overnight(tile: Tile): Tile {
  if (!tile.watered) return tile;
  if (!tile.crop) return EMPTY_TILE;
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
  const missingAmmo = Math.max(0, ammoForNight({ ...farm, day: farm.day + 1 }) - total(farm.byproducts));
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
      crows: [],
      crowsToCome: 0,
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
      repairing: null,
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

/** Every enemy has come, and is dead or gone. */
function isNightOver({ phase, slugs, crows, slugsToCome, crowsToCome }: Farm): boolean {
  return phase === "night" && slugs.length + crows.length + slugsToCome + crowsToCome === 0;
}

export function stepClock(world: World, seconds: number): World {
  const { farm } = world;
  const secondsLeft = (isNightOver(farm) ? Math.min(farm.secondsLeft, DAWN_AFTER_LAST) : farm.secondsLeft) - seconds;
  if (secondsLeft > 0) {
    const later = { ...world, farm: { ...farm, secondsLeft } };
    return !vanIsHere(farm) && vanIsHere(later.farm) ? welcomeVan(later) : later;
  }
  switch (farm.phase) {
    case "day":
      return endDay(world);
    case "dusk": {
      const { slugs, crows } = enemiesTonight(farm, farm.tiles.filter((tile) => tile.crop).length);
      const arrivals = { slugsToCome: slugs, nextSlugIn: 0, crowsToCome: crows, nextCrowIn: nextArrival(NIGHT_SECONDS, crows + 1) };
      return { ...world, farm: { ...farm, ...arrivals, phase: "night", secondsLeft: NIGHT_SECONDS } };
    }
    case "night":
      return endNight(world, 0);
    case "morning":
      return world;
  }
}
