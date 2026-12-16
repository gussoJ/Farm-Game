import { nextRandom } from "./random";
import { EMPTY_REPORT, EMPTY_TILE, type Farm, type Tile, type World } from "./state";
import {
  CROPS,
  DAY_SECONDS,
  DUSK_SECONDS,
  MORNING_AMMO_MARGIN,
  NIGHT_BASE_SLUGS,
  NIGHT_MAX_SLUGS,
  NIGHT_SECONDS,
  NIGHT_SLUGS_PER_DAY,
  NIGHT_SPAWN_SECONDS,
  PLAYER_MAX_HP,
  SHOOTER,
  SLUG,
  START_SEEDS,
} from "./tuning";

export function slugsForNight(day: number): number {
  return Math.min(NIGHT_MAX_SLUGS, NIGHT_BASE_SLUGS + NIGHT_SLUGS_PER_DAY * (day - 1));
}

/** Seconds between arrivals on the given night. */
export function slugInterval(day: number): number {
  return NIGHT_SPAWN_SECONDS / slugsForNight(day);
}

function ammoForNight(day: number): number {
  return Math.ceil(((slugsForNight(day) * SLUG.hp) / SHOOTER.damage) * MORNING_AMMO_MARGIN);
}

export function startDayIfReady(world: World): World {
  if (!world.players.every((player) => player.ready)) return world;
  return {
    ...world,
    farm: { ...world.farm, phase: "day", secondsLeft: DAY_SECONDS, report: EMPTY_REPORT },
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
  const farm = trample(world.farm, cropsTrampled);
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
      seeds: Math.max(farm.seeds, START_SEEDS),
      ammo: Math.max(farm.ammo, ammoForNight(farm.day + 1)),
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

export function stepClock(world: World, seconds: number): World {
  const { farm } = world;
  const secondsLeft = farm.secondsLeft - seconds;
  if (secondsLeft > 0) return { ...world, farm: { ...farm, secondsLeft } };
  switch (farm.phase) {
    case "day":
      return { ...world, farm: { ...farm, phase: "dusk", secondsLeft: DUSK_SECONDS } };
    case "dusk":
      return {
        ...world,
        farm: {
          ...farm,
          phase: "night",
          secondsLeft: NIGHT_SECONDS,
          slugsToCome: slugsForNight(farm.day),
          nextSlugIn: 0,
        },
      };
    case "night":
      return endNight(world, 0);
    case "morning":
      return world;
  }
}
