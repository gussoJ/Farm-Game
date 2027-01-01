import { orderFor, sendVanOff, vanIsHere, welcomeVan } from "./economy";
import { countOf, planNight, waysOf } from "./nights";
import { nextRandom } from "./random";
import { placeFinds } from "./finds";
import { isThrown } from "./mushrooms";
import { dawnLand } from "./land";
import { specialFor } from "./orders";
import { growThorns } from "./plants";
import { shareOutDrops } from "./rare";
import { cleared, dawnTiles } from "./soil";
import { bodyOfSeat, COLD_STOVES, EMPTY_REPORT, type Farm, NO_DISHES, type World } from "./state";
import { sprinkle, techTier } from "./tech";
import {
  CROWS_FROM_DAY,
  DAWN_AFTER_LAST,
  DAY_SECONDS,
  DAYS_PER_EXTRA_CROW,
  DUSK_SECONDS,
  FREE_SEEDS,
  NIGHT_BASE_SLUGS,
  NIGHT_CROW_SHARE,
  NIGHT_DAYS_PER_TIER,
  NIGHT_ENEMIES_PER_CROP,
  NIGHT_MAX_CROWS,
  NIGHT_MAX_SLUGS,
  NIGHT_MIN_ENEMIES,
  NIGHT_SECONDS,
  NIGHT_SLUGS_PER_DAY,
  SLUG,
} from "./tuning";

/** Better tools attract tougher nights: having tech counts as a few more days. */
function nightLevel(farm: Pick<Farm, "day" | "tech" | "second">): number {
  return farm.day + techTier(farm) * NIGHT_DAYS_PER_TIER;
}

/** Health of the slugs that come tonight. */
export function slugHp(farm: Pick<Farm, "day" | "tech" | "second">): number {
  return Math.min(SLUG.maxHp, SLUG.hp + SLUG.hpPerDay * (nightLevel(farm) - 1));
}

/** Meters per second of the slugs that come tonight. */
export function slugSpeed(farm: Pick<Farm, "day" | "tech" | "second">): number {
  return Math.min(SLUG.maxSpeed, SLUG.speed + SLUG.speedPerDay * (nightLevel(farm) - 1));
}

export interface Enemies {
  readonly slugs: number;
  readonly crows: number;
}

/** Who comes tonight, given how many crops are planted. A farm that is struggling gets a night it can handle. */
export function enemiesTonight(farm: Pick<Farm, "day" | "tech" | "second">, planted: number): Enemies {
  const level = nightLevel(farm);
  const hungry = Math.max(NIGHT_MIN_ENEMIES, Math.floor(planted * NIGHT_ENEMIES_PER_CROP));
  const mostCrows = farm.day < CROWS_FROM_DAY ? 0 : 1 + Math.floor((level - CROWS_FROM_DAY) / DAYS_PER_EXTRA_CROW);
  const crows = Math.min(mostCrows, NIGHT_MAX_CROWS, Math.max(1, Math.floor(hungry * NIGHT_CROW_SHARE)));
  const mostSlugs = Math.min(NIGHT_MAX_SLUGS, NIGHT_BASE_SLUGS + NIGHT_SLUGS_PER_DAY * (level - 1));
  return { slugs: Math.min(mostSlugs, hungry - crows), crows };
}

export function startDayIfReady(world: World): World {
  if (!world.players.every((player) => player.ready)) return world;
  const { farm, events } = sprinkle(world.farm);
  return {
    ...world,
    farm: { ...farm, phase: "day", secondsLeft: DAY_SECONDS, report: EMPTY_REPORT, crate: NO_DISHES, crateBonus: 0 },
    players: world.players.map((player) => ({ ...player, ready: false })),
    events: [...world.events, ...events],
  };
}

/** Empties up to `count` random planted tiles. */
function trample(farm: Farm, count: number): Farm {
  const planted = farm.tiles.flatMap((tile, index) => (tile.crop ? [index] : []));
  if (count === 0 || planted.length === 0) return farm;
  const [value, random] = nextRandom(farm.random);
  const unlucky = planted[Math.floor(value * planted.length)];
  const tiles = farm.tiles.map((tile, index) => (index === unlucky ? cleared(tile) : tile));
  const report = { ...farm.report, trampled: farm.report.trampled + 1 };
  return trample({ ...farm, random, tiles, report }, count - 1);
}

/** Once a night is decided, what its thieves still carry is gone with them and counts as eaten. */
export function loseLoot(farm: Farm): Farm {
  const carried = [...farm.crows, ...farm.harvesters].filter(({ loot }) => loot).length;
  if (carried === 0) return farm;
  return {
    ...farm,
    report: { ...farm.report, eaten: farm.report.eaten + carried },
    crows: farm.crows.map((crow) => ({ ...crow, loot: null })),
    harvesters: farm.harvesters.map((harvester) => ({ ...harvester, loot: null })),
  };
}

/** Dawn. The farm is never lost: a bad night only costs crops. */
export function endNight(night: World, cropsTrampled: number): World {
  const world = shareOutDrops(night);
  const planted = world.farm.tiles.filter((tile) => tile.crop).length;
  const farm = trample(loseLoot(world.farm), Math.min(cropsTrampled, Math.floor(planted / 2)));
  const [order, ordered] = orderFor(farm.day + 1, farm.random, farm.land);
  const dawn = dawnTiles({ tiles: farm.tiles, random: ordered, fitted: farm.fitted });
  const { tiles, compost } = dawnLand({ ...farm, tiles: dawn.tiles });
  const [special, afterSpecial] = specialFor(farm, farm.day + 1, dawn.random);
  const { finds, random, nextId } = placeFinds({ ...farm, ...dawn, random: afterSpecial });
  return {
    ...world,
    farm: {
      ...farm,
      day: farm.day + 1,
      phase: "morning",
      secondsLeft: 0,
      tiles,
      compost,
      thorns: growThorns(farm.thorns),
      finds,
      nextId,
      slugs: [],
      slugsToCome: 0,
      crows: [],
      crowsToCome: 0,
      patches: [],
      beetles: [],
      spitters: [],
      moles: [],
      harvesters: [],
      lobs: [],
      // Kept so the next night can be of another kind, but marked as over.
      tonight: farm.tonight && { ...farm.tonight, next: farm.tonight.waves.length },
      seeds: { ...farm.seeds, carrot: Math.max(farm.seeds.carrot, FREE_SEEDS) },
      order,
      special,
      takingSpecial: false,
      stood: [],
      random,
    },
    players: world.players.map((player) => ({
      ...player,
      hp: bodyOfSeat(farm, player.slot).hp,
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

/** The day is over: the van leaves, whatever is still in the kitchen is gone, and tonight is planned and announced. */
function endDay(world: World): World {
  const settled = sendVanOff(world);
  const [tonight, random] = planNight(settled.farm);
  const announced = { type: "nightKind", kind: tonight.kind, from: waysOf(tonight), ...(tonight.elite && { elite: tonight.elite }) } as const;
  return {
    ...settled,
    farm: { ...settled.farm, phase: "dusk", secondsLeft: DUSK_SECONDS, stoves: COLD_STOVES, crate: NO_DISHES, crateBonus: 0, finds: settled.farm.finds.filter(isThrown), tonight, random },
    players: settled.players.map((player) => ({ ...player, carrying: null, chopping: null, ready: false })),
    events: [...settled.events, announced],
  };
}

/** Nightfall: everyone in tonight's plan is on the way. A farm that skipped the end of the day plans now. */
function startNight(world: World): World {
  const planned = world.farm.tonight?.next === 0 ? world.farm.tonight : null;
  const [tonight, random] = planned ? [planned, world.farm.random] : planNight(world.farm);
  const farm = { ...world.farm, tonight, random };
  const waves = tonight.waves;
  const slugsToCome = waves.reduce((sum, wave) => sum + countOf(wave).ground, 0);
  const crowsToCome = waves.reduce((sum, wave) => sum + countOf(wave).crows, 0);
  return { ...world, farm: { ...farm, slugsToCome, crowsToCome, phase: "night", secondsLeft: NIGHT_SECONDS } };
}

/** Every enemy has come, and is dead or gone. */
function isNightOver({ phase, slugs, crows, beetles, spitters, moles, harvesters, slugsToCome, crowsToCome }: Farm): boolean {
  return phase === "night" && slugs.length + crows.length + beetles.length + spitters.length + moles.length + harvesters.length + slugsToCome + crowsToCome === 0;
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
    case "dusk":
      return startNight(world);
    case "night":
      return endNight(world, 0);
    case "morning":
      return world;
  }
}
