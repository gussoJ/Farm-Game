import { along, angleTo, type Moved, nearestExit } from "./enemies";
import { clampToFarm } from "./movement";
import { enemiesTonight, slugHp } from "./phases";
import { nextRandom } from "./random";
import type { CropId, Crow, EntranceId, Farm, Night, NightKind, Point, Slug, Temper, Wave } from "./state";
import { ENTRANCES } from "./standIn";
import {
  CROW,
  FIRST_WAVE_SECONDS,
  HUNT_BOLD_SHARE,
  RAID_CROWS,
  SLUG_SPACING,
  SWARM_HP,
  TEMPERS,
  WAVE_LULL_ENEMIES,
  WAVE_WARNING_SECONDS,
  WAVES,
} from "./tuning";

const KINDS: readonly NightKind[] = ["swarm", "pincer", "raid", "hunt", "siege"];
/** The first three nights teach one thing each. */
const FIRST_KINDS: readonly NightKind[] = ["swarm", "pincer", "raid"];
export const ENTRANCE_IDS = Object.keys(ENTRANCES) as readonly EntranceId[];
const OPPOSITE: Readonly<Record<EntranceId, EntranceId>> = {
  west: "east",
  east: "west",
  north: "south",
  south: "north",
  southWest: "gateway",
  gateway: "southWest",
};

/** A random pick, and the random state after it. */
function pick<T>(options: readonly T[], random: number): readonly [T, number] {
  const [value, next] = nextRandom(random);
  const choice = options[Math.floor(value * options.length)] ?? options[0];
  if (choice === undefined) throw new Error("nothing to pick from");
  return [choice, next];
}

function kindOf(day: number, last: NightKind | undefined, random: number): readonly [NightKind, number] {
  const fixed = FIRST_KINDS[day - 1];
  return fixed ? [fixed, random] : pick(KINDS.filter((kind) => kind !== last), random);
}

/** Which ways in each of the four waves uses. The first is announced at dusk. */
function waysIn(kind: NightKind, random: number): readonly [readonly (readonly EntranceId[])[], number] {
  const [first, afterFirst] = pick(ENTRANCE_IDS, random);
  const [second, afterSecond] = pick(ENTRANCE_IDS.filter((id) => id !== first && id !== OPPOSITE[first]), afterFirst);
  const [third, next] = pick(ENTRANCE_IDS.filter((id) => id !== first && id !== second), afterSecond);
  const facing = OPPOSITE[first];
  const plans: Readonly<Record<NightKind, readonly (readonly EntranceId[])[]>> = {
    swarm: [[first], [first], [first], [first]],
    pincer: [[first], [first, facing], [first, facing], [first, facing]],
    raid: [[first], [second], [first, second], [first, second, third]],
    hunt: [[first], [second], [first, second], [first, second, third]],
    siege: [[first], [second], [first, second, third], [first, second, third]],
  };
  return [plans[kind], next];
}

/** Splits a count over the waves by their shares, so the parts always add up to the whole. */
export function split(count: number, shares: readonly number[]): readonly number[] {
  const sum = shares.reduce((total, share) => total + share, 0);
  let before = 0;
  return shares.map((share) => {
    const at = sum === 0 ? 0 : before + share / sum;
    const part = Math.round(count * at) - Math.round(count * before);
    before = at;
    return part;
  });
}

function temperOf(day: number, kind: NightKind, value: number): Temper {
  if (kind === "hunt" && value < HUNT_BOLD_SHARE) return "bold";
  const allowed = (Object.keys(TEMPERS) as Temper[]).filter((temper) => day >= TEMPERS[temper].fromDay);
  const total = allowed.reduce((sum, temper) => sum + TEMPERS[temper].share, 0);
  let left = (kind === "hunt" ? (value - HUNT_BOLD_SHARE) / (1 - HUNT_BOLD_SHARE) : value) * total;
  return allowed.find((temper) => (left -= TEMPERS[temper].share) < 0) ?? "greedy";
}

function tempers(day: number, kind: NightKind, count: number, random: number): readonly [readonly Temper[], number] {
  return Array.from({ length: count }).reduce<readonly [readonly Temper[], number]>(
    ([list, state]) => {
      const [value, next] = nextRandom(state);
      return [[...list, temperOf(day, kind, value)], next];
    },
    [[], random],
  );
}

/** Tonight's plan, made at dusk from the day, the farm's tech, its crops and its random state. */
export function planNight(farm: Farm): readonly [Night, number] {
  const planted = farm.tiles.filter((tile) => tile.crop).length;
  const [kind, afterKind] = kindOf(farm.day, farm.tonight?.kind, farm.random);
  const usual = enemiesTonight(farm, planted);
  const crows = kind === "raid" ? Math.min(usual.slugs + usual.crows - 1, usual.crows * RAID_CROWS) : usual.crows;
  const slugs = usual.slugs + usual.crows - crows;
  const [ways, afterWays] = waysIn(kind, afterKind);
  const slugCounts = split(slugs, WAVES.map((wave) => wave.slugs));
  const crowCounts = split(crows, WAVES.map((wave) => (kind === "raid" ? wave.slugs : wave.crows)));
  let random = afterWays;
  const waves = WAVES.map((wave, index): Wave => {
    const [list, next] = tempers(farm.day, kind, slugCounts[index] ?? 0, random);
    random = next;
    return { from: ways[index] ?? [], slugs: list, crows: crowCounts[index] ?? 0, after: wave.after };
  });
  return [{ kind, waves, next: 0, countdown: FIRST_WAVE_SECONDS }, random];
}

/** Where the `index`th slug through a way in starts: side by side across it, rows further in. */
function slugSpot(id: EntranceId, index: number): Point {
  const door = ENTRANCES[id];
  const inward = angleTo(door, { x: 0, z: 0 });
  const across = ((index % 3) - 1) * SLUG_SPACING;
  const row = Math.floor(index / 3) * SLUG_SPACING;
  const spot = along(along(door, inward, row + 0.01), inward + Math.PI / 2, across);
  return { x: clampToFarm(spot.x), z: clampToFarm(spot.z) };
}

/** The crop a new slug likes best: that of a random planted tile, so it likes what the farm grows. */
function likedCrop(farm: Farm, random: number): readonly [CropId, number] {
  const crops = farm.tiles.flatMap((tile) => (tile.crop ? [tile.crop] : []));
  return crops.length > 0 ? pick(crops, random) : ["carrot", random];
}

function spawnSlugs(farm: Farm, wave: Wave): Farm {
  return wave.slugs.reduce<Farm>((now, temper, index) => {
    const door = wave.from[index % wave.from.length] ?? "north";
    const [likes, random] = likedCrop(now, now.random);
    const hp = slugHp(now) * (now.tonight?.kind === "swarm" ? SWARM_HP : 1);
    const spot = slugSpot(door, Math.floor(index / wave.from.length));
    const slug: Slug = { ...spot, id: now.nextId, hp, maxHp: hp, act: "crawl", since: 0, angle: angleTo(spot, { x: 0, z: 0 }), temper, likes, meal: 0, foe: null, full: false, slowed: 0 };
    return { ...now, random, nextId: now.nextId + 1, slugs: [...now.slugs, slug] };
  }, farm);
}

/** Crows come over the trees on the side of the wave's first way in, a little apart. */
function spawnCrows(farm: Farm, wave: Wave): Farm {
  const door = ENTRANCES[wave.from[0] ?? "north"];
  return Array.from({ length: wave.crows }).reduce<Farm>((now, _, index) => {
    const edge = nearestExit(door, CROW.hideDistance);
    const shift = (index - (wave.crows - 1) / 2) * SLUG_SPACING * 2;
    const spot = Math.abs(edge.x) > Math.abs(edge.z) ? { x: edge.x, z: clampToFarm(edge.z + shift) } : { x: clampToFarm(edge.x + shift), z: edge.z };
    const crow: Crow = { ...spot, id: now.nextId, hp: CROW.hp, height: CROW.height, act: "arrive", since: 0, angle: angleTo(spot, { x: 0, z: 0 }), target: null, loot: null, scares: 0, full: false, slowed: 0 };
    return { ...now, nextId: now.nextId + 1, crows: [...now.crows, crow] };
  }, farm);
}

/** Brings in the next wave and starts the wait for the one after it. */
function sendWave(moved: Moved, night: Night): Moved {
  const wave = night.waves[night.next];
  if (!wave) return moved;
  const next = night.next + 1;
  const tonight = { ...night, next, countdown: night.waves[next]?.after ?? 0 };
  const farm = spawnCrows(spawnSlugs({ ...moved.farm, tonight }, wave), wave);
  const arrived = { ...farm, slugsToCome: farm.slugsToCome - wave.slugs.length, crowsToCome: farm.crowsToCome - wave.crows };
  return { ...moved, farm: arrived, events: [...moved.events, { type: "waveCame", wave: night.next, from: wave.from }] };
}

/** Counts down to the next wave. It comes early once the farm is nearly clear, after a short warning. */
export function stepWaves(moved: Moved, seconds: number): Moved {
  const night = moved.farm.tonight;
  if (!night || night.next >= night.waves.length) return moved;
  const { slugs, crows } = moved.farm;
  const isQuiet = slugs.filter((slug) => !slug.full).length + crows.filter((crow) => !crow.full).length <= WAVE_LULL_ENEMIES;
  const before = isQuiet ? Math.min(night.countdown, WAVE_WARNING_SECONDS + seconds) : night.countdown;
  const countdown = before - seconds;
  if (countdown <= 1e-9) return sendWave(moved, night);
  const wave = night.waves[night.next];
  const warn = wave && before > WAVE_WARNING_SECONDS && countdown <= WAVE_WARNING_SECONDS;
  const events = warn ? [...moved.events, { type: "waveComing", wave: night.next, from: wave.from, seconds: countdown } as const] : moved.events;
  return { ...moved, farm: { ...moved.farm, tonight: { ...night, countdown } }, events };
}
