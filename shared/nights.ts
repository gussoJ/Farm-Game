import { along, angleTo, clampToWorld, type Moved, nearestExit, twistOf } from "./enemies";
import { clampToFarm } from "./movement";
import { swollen } from "./bloated";
import { spawnHarvester } from "./harvesters";
import { canDig, type Comes, molesLeft, withLoners, withoutWorth } from "./loners";
import { spawnMole } from "./moles";
import { type Enemies, enemiesTonight, slugHp, slugSpeed } from "./phases";
import { eliteOf, queenAt, snatchFrom, spawnBeetle, spawnHeavies, squadsFor } from "./squads";
import { nextRandom } from "./random";
import { type CropId, type Crow, distance, type EntranceId, type Farm, type LonerId, nearest, type Night, type NightKind, type Point, type Slug, type Squad, type SquadKind, type Temper, type Wave } from "./state";
import { ALL_ENTRANCES, ENTRANCES, entranceById, entrancesFor, farthestWay, type Owned } from "./world";
import {
  BLOATED,
  BOLD_RISE,
  COMES,
  CROW,
  DAY_ONE_SLUGS,
  DIG_NIGHT,
  NIGHT_MIN_ENEMIES,
  HUNT_COUNT,
  LEAP,
  LONERS,
  NIGHT_MOST_PER_CROP,
  PINCER_COUNT,
  PINCER_LATE,
  QUEEN,
  QUEEN_WORTH,
  FINAL_BOLD,
  FIRST_WAVE_SECONDS,
  HUNT_BOLD_SHARE,
  RAID_CROWS,
  SLUG_SPACING,
  SIEGE_HP,
  SWARM,
  TEMPERS,
  WAVE_LULL_ENEMIES,
  WAVE_SHORTEST_SECONDS,
  WAVE_WARNING_SECONDS,
  WAVES,
} from "./tuning";

/** The kinds any farm can meet. A dig night joins them later, see loners.ts. */
export const KINDS: readonly NightKind[] = ["swarm", "pincer", "raid", "hunt", "siege"];
/** The first three nights teach one thing each. */
export const FIRST_KINDS: readonly NightKind[] = ["swarm", "pincer", "raid"];
export const ENTRANCE_IDS: readonly EntranceId[] = ENTRANCES.map(({ id }) => id);

/** A random pick, and the random state after it. */
function pick<T>(options: readonly T[], random: number): readonly [T, number] {
  const [value, next] = nextRandom(random);
  const choice = options[Math.floor(value * options.length)] ?? options[0];
  if (choice === undefined) throw new Error("nothing to pick from");
  return [choice, next];
}

function kindOf(day: number, last: NightKind | undefined, random: number, kinds: readonly NightKind[]): readonly [NightKind, number] {
  const fixed = FIRST_KINDS[day - 1];
  return fixed ? [fixed, random] : pick(kinds.filter((kind) => kind !== last), random);
}

/**
 * The night's ways in, at most two and all told at dusk: a swarm and a dig night have one, a pincer and a hunt two facing each other,
 * a raid and a siege two side by side. Only ways in on the fence of the land owned are used.
 */
function waysIn(kind: NightKind, random: number, land: Owned): readonly [readonly EntranceId[], number] {
  const open = entrancesFor(land).map(({ id }) => id);
  const [first, afterFirst] = pick(open, random);
  const facing = farthestWay(first, land);
  if (kind === "swarm" || kind === "dig") return [[first], afterFirst];
  if (kind === "pincer" || kind === "hunt") return [[first, facing], afterFirst];
  const [second, next] = pick(open.filter((id) => id !== first && id !== facing), afterFirst);
  return [[first, second], next];
}

/** The open way in furthest from all of `used`, for harvester pests: whoever stops one has to leave the gate. Undefined with every way in use. */
export function wayAside(used: readonly EntranceId[], land: Owned): EntranceId | undefined {
  const gap = (way: Point): number => Math.min(...used.map((id) => distance(way, entranceById(id))));
  return entrancesFor(land).filter(({ id }) => !used.includes(id)).toSorted((a, b) => gap(b) - gap(a))[0]?.id;
}

/** Every way in the slugs, crows and squads of tonight's waves use, in order. Harvester pests have one to themselves: a wave's `aside`. */
export function waysOf({ waves }: Pick<Night, "waves">): readonly EntranceId[] {
  return [...new Set(waves.flatMap((wave) => [...wave.from, ...(wave.squads ?? []).map((squad) => squad.from)]))];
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

/** Days a rise has been going on `day`: none before it starts, no more once it stops. */
const risen = (day: number, { fromDay, untilDay }: { readonly fromDay: number; readonly untilDay: number }): number => Math.max(0, Math.min(day, untilDay) - fromDay + 1);

/** A temper's weight among a night's slugs. The bold one grows with the rounds. */
const shareOf = (temper: Temper, day: number): number => TEMPERS[temper].share + (temper === "bold" ? risen(day, BOLD_RISE) * BOLD_RISE.perDay : 0);

function temperOf(day: number, kind: NightKind, value: number): Temper {
  // A swarm goes for the crops, so letting it through costs the harvest.
  if (kind === "siege" || kind === "swarm") return "greedy";
  if (kind === "dig") return value < DIG_NIGHT.bold ? "bold" : "shy";
  if (kind === "hunt" && value < HUNT_BOLD_SHARE) return "bold";
  const allowed = (Object.keys(TEMPERS) as Temper[]).filter((temper) => day >= TEMPERS[temper].fromDay);
  const total = allowed.reduce((sum, temper) => sum + shareOf(temper, day), 0);
  let left = (kind === "hunt" ? (value - HUNT_BOLD_SHARE) / (1 - HUNT_BOLD_SHARE) : value) * total;
  return allowed.find((temper) => (left -= shareOf(temper, day)) < 0) ?? "greedy";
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

/** The last wave sends more slugs at the players each day, its squads' too, but for the shy screen of a snatch; a swarm and a siege still go for the crops, and a dig night has its own share of them. */
function bolder(wave: Wave, day: number, kind: NightKind): Wave {
  if (kind === "swarm" || kind === "siege" || kind === "dig") return wave;
  let more = risen(day, FINAL_BOLD) * FINAL_BOLD.perDay;
  const turn = (tempers: readonly Temper[]): readonly Temper[] => tempers.map((temper) => (more-- > 0 ? "bold" : temper));
  const slugs = turn(wave.slugs);
  return { ...wave, slugs, squads: (wave.squads ?? []).map((squad) => (squad.kind === "snatch" ? squad : { ...squad, slugs: turn(squad.slugs) })) };
}

/** Day one's waves, cut from the end if the farm has fewer crops than the lesson needs. */
function dayOne(slugs: number): readonly number[] {
  let left = slugs;
  return DAY_ONE_SLUGS.map((count) => {
    const part = Math.min(count, left);
    left -= part;
    return part;
  });
}

/** How many crows tonight: on a raid at least half of everyone, and none on a dig night. */
function crowsOf(kind: NightKind, usual: Enemies): number {
  if (kind === "dig") return 0;
  if (kind !== "raid") return usual.crows;
  const all = usual.slugs + usual.crows;
  return Math.min(all - 1, Math.max(Math.ceil(all / 2), usual.crows * RAID_CROWS));
}

/** `counts` with `taken` removed, from the last one backward. */
function withoutFromEnd(counts: readonly number[], taken: number): readonly number[] {
  let left = taken;
  return counts.toReversed().map((each) => {
    const off = Math.min(each, left);
    left -= off;
    return each - off;
  }).toReversed();
}

/** Tonight's plan, made at dusk from the day, the farm's tech, its crops and its random state. `comes`: which pests of phase 8 may be in it. */
export function planNight(farm: Farm, comes: Comes = COMES): readonly [Night, number] {
  const planted = farm.tiles.filter((tile) => tile.crop).length;
  const [kind, afterKind] = kindOf(farm.day, farm.tonight?.kind, farm.random, canDig(farm, comes) ? [...KINDS, "dig"] : KINDS);
  const usual = enemiesTonight(farm, planted);
  const crows = crowsOf(kind, usual);
  const most = Math.max(NIGHT_MIN_ENEMIES, Math.floor(planted * NIGHT_MOST_PER_CROP)) - crows;
  const slugs = Math.min(most, Math.round((usual.slugs + usual.crows - crows) * (kind === "swarm" && farm.day > 1 ? SWARM.count : kind === "hunt" ? HUNT_COUNT : kind === "pincer" ? PINCER_COUNT : 1)));
  const [ways, afterWays] = waysIn(kind, afterKind, farm.land);
  const aside = wayAside(ways, farm.land);
  const slugCounts = farm.day === 1 ? dayOne(Math.max(NIGHT_MIN_ENEMIES, Math.floor(planted * NIGHT_MOST_PER_CROP))) : split(slugs, WAVES.map((wave) => wave.slugs));
  const crowCounts = split(crows, WAVES.map((wave) => (kind === "raid" ? wave.slugs : wave.crows)));
  // A farm too small to feed the queen and her crows gets no queen; otherwise she takes her share from the last waves first.
  const named = eliteOf(farm.day);
  const total = slugCounts.reduce((sum, each) => sum + each, 0);
  const elite = named === "queen" && total < QUEEN.marks + QUEEN.calls + 1 ? undefined : named;
  const onePass = total < QUEEN_WORTH + 1;
  const loose = elite === "queen" ? withoutFromEnd(slugCounts, onePass ? QUEEN.marks + QUEEN.calls : QUEEN_WORTH) : slugCounts;
  const { counts, loners, snatch, random: afterLoners } = withLoners(farm, kind, loose, afterWays, comes);
  let picked = { last: undefined as SquadKind | undefined, random: afterLoners };
  let moles = molesLeft(farm, kind, [...loners.flat(), ...(snatch === null ? [] : (["harvester"] as const))], comes);
  const waves = WAVES.map((wave, index): Wave => {
    const isFinal = index === WAVES.length - 1;
    const slugCount = loose[index] ?? 0;
    // A tunnel's mole needs its worth in slugs, and one at least that follows the beetle.
    const spare = Math.floor(((counts[index] ?? 0) - 1) / LONERS.mole.worth);
    const squads = squadsFor(farm.day, kind, index, ways, slugCount, picked, Math.min(moles, spare));
    moles -= squads.moles;
    const [list, next] = farm.day === 1 ? [Array.from({ length: slugCount }, () => "bold" as const), squads.random] : tempers(farm.day, kind, slugCount - squads.slugs, squads.random);
    picked = { last: squads.last, random: next };
    const from = index === 0 ? ways.slice(0, 1) : ways;
    const hasThief = index === snatch || (loners[index] ?? []).some((id) => id === "harvester" || id === "loaded");
    const made: Wave = { from, slugs: list, crows: crowCounts[index] ?? 0, after: wave.after, squads: index === snatch ? [...squads.squads, ...snatchFrom(ways[0] ?? "north")] : squads.squads, ...(loners[index]?.length && { loners: loners[index] }), ...(hasThief && aside && { aside }), ...(isFinal && elite && { elite }), ...(isFinal && elite === "queen" && onePass && { onePass }) };
    return withoutWorth(isFinal ? bolder(made, farm.day, kind) : made);
  });
  return [{ kind, waves, next: 0, countdown: FIRST_WAVE_SECONDS, ...(elite && { elite }) }, picked.random];
}

/** Where the `index`th slug through a way in starts: out in the trees, side by side, later rows and late ones further back. */
function slugSpot(id: EntranceId, index: number, back = 0): Point {
  const door = entranceById(id);
  const inward = angleTo(door.spawn, door);
  const across = ((index % 3) - 1) * SLUG_SPACING;
  const row = Math.floor(index / 3) * SLUG_SPACING + back;
  return clampToWorld(along(along(door.spawn, inward, -row), inward + Math.PI / 2, across));
}

/** The crop a new slug likes best: that of a random planted tile, so it likes what the farm grows. */
function likedCrop(farm: Farm, random: number): readonly [CropId, number] {
  const crops = farm.tiles.flatMap((tile) => (tile.crop ? [tile.crop] : []));
  return crops.length > 0 ? pick(crops, random) : ["carrot", random];
}

export function spawnSlugs(farm: Farm, wave: Pick<Wave, "from" | "slugs"> & Partial<Wave>, back = 0): Farm {
  return wave.slugs.reduce<Farm>((now, temper, index) => {
    const door = wave.from[index % wave.from.length] ?? "north";
    const [likes, random] = likedCrop(now, now.random);
    const kind = twistOf(now);
    const hp = kind === "swarm" ? SWARM.hp : slugHp(now) * (kind === "siege" ? SIEGE_HP : 1);
    const late = kind === "pincer" && index % wave.from.length === 1 ? PINCER_LATE * slugSpeed(now) : 0;
    const spot = slugSpot(door, Math.floor(index / wave.from.length), back + late);
    // A pincer's late side goes for the crops while the pair is busy with the first.
    const wants = late > 0 ? "greedy" : temper;
    const slug: Slug = { ...spot, id: now.nextId, hp, maxHp: hp, act: "crawl", since: 0, angle: angleTo(spot, { x: 0, z: 0 }), temper: wants, likes, meal: 0, foe: null, full: false, slowed: 0, ...(now.day < LEAP.fromDay && { lunges: true }) };
    return { ...now, random, nextId: now.nextId + 1, slugs: [...now.slugs, slug] };
  }, farm);
}

/** Where the `index`th of `count` crows comes in over the trees, beyond `from`. */
function crowSpot(from: EntranceId, index: number, count: number): Point {
  const edge = nearestExit(entranceById(from), CROW.hideDistance);
  const shift = (index - (count - 1) / 2) * SLUG_SPACING * 2;
  return Math.abs(edge.x) > Math.abs(edge.z) ? { x: edge.x, z: clampToFarm(edge.z + shift) } : { x: clampToFarm(edge.x + shift), z: edge.z };
}

/** Crows come over the trees on the side of `from`, a little apart. */
function spawnCrows(farm: Farm, from: EntranceId, count: number): Farm {
  return Array.from({ length: count }).reduce<Farm>((now, _, index) => {
    const spot = crowSpot(from, index, count);
    const crow: Crow = { ...spot, id: now.nextId, hp: CROW.hp, height: CROW.height, act: "arrive", since: 0, angle: angleTo(spot, { x: 0, z: 0 }), target: null, loot: null, scares: 0, full: false, slowed: 0 };
    return { ...now, nextId: now.nextId + 1, crows: [...now.crows, crow] };
  }, farm);
}

/**
 * The pests of phase 8 of a wave or a squad, beside its slugs, and its harvester pests by the way in they have to themselves, if any.
 * Those that come late wait in the trees instead of starting further out: they are quick.
 */
function spawnLoners(farm: Farm, ids: readonly LonerId[], from: EntranceId, beside: number, aside?: EntranceId, late = 0): Farm {
  const back = late * slugSpeed(farm);
  return ids.reduce<Farm>((now, id, index) => {
    const at = slugSpot(from, beside + index, back);
    if (id === "mole") return spawnMole(now, at);
    if (id !== "bloated") return spawnHarvester(now, aside ? slugSpot(aside, index) : slugSpot(from, beside + index), id === "loaded", late);
    const { slugs, ...next } = spawnSlugs(now, { from: [from], slugs: ["greedy"] }, back);
    return { ...next, slugs: slugs.map((slug) => (slug.id === now.nextId ? { ...swollen(slug), ...at } : slug)) };
  }, farm);
}

/** A squad's slugs, crows, beetles, spitters and pests of phase 8, those that come late further out. */
function spawnSquad(farm: Farm, squad: Squad, aside?: EntranceId): Farm {
  const back = squad.late * slugSpeed(farm);
  const withSlugs = spawnSlugs(farm, { from: [squad.from], slugs: squad.slugs }, back);
  const withLone = spawnLoners(withSlugs, squad.loners ?? [], squad.from, squad.slugs.length, aside, squad.late);
  return spawnHeavies(spawnCrows(withLone, squad.from, squad.crows), squad, slugSpot, back);
}

/** Old Ironback walks in through the first way; the Magpie Queen flies in over it. */
function spawnElite(farm: Farm, { elite, onePass }: Wave, from: EntranceId): Farm {
  if (elite === "ironback") return spawnBeetle(farm, slugSpot(from, 0, SLUG_SPACING * 2), true);
  if (elite !== "queen") return farm;
  return { ...farm, nextId: farm.nextId + 1, crows: [...farm.crows, { ...queenAt(farm.nextId, crowSpot(from, 0, 1), CROW.height), ...(onePass && { again: true }) }] };
}

/** The pests of phase 8 in a wave, its squads' too. */
const lonersOf = ({ loners = [], squads = [] }: Wave): readonly LonerId[] => [...loners, ...squads.flatMap((squad) => squad.loners ?? [])];

/** How many crops a night could cost at most: one for each slug and crow, the queen's share for her, and what LONERS says each of the others eats. */
export function eatersOf({ waves }: Pick<Night, "waves">): number {
  return waves.reduce((sum, wave) => {
    const squads = wave.squads ?? [];
    const queen = wave.elite !== "queen" ? 0 : wave.onePass ? QUEEN.marks + QUEEN.calls : QUEEN_WORTH;
    return sum + wave.slugs.length + wave.crows + queen + lonersOf(wave).reduce((all, id) => all + LONERS[id].eats, 0) + squads.reduce((all, squad) => all + squad.slugs.length + squad.crows, 0);
  }, 0);
}

/** Everyone a wave brings that counts toward `slugsToCome` and `crowsToCome`. */
export function countOf(wave: Wave): { readonly ground: number; readonly crows: number } {
  const squads = wave.squads ?? [];
  const ground = wave.slugs.length + squads.reduce((sum, squad) => sum + squad.slugs.length + squad.beetles + squad.spitters, 0) + lonersOf(wave).length + (wave.elite === "ironback" ? 1 : 0);
  const crows = wave.crows + squads.reduce((sum, squad) => sum + squad.crows, 0) + (wave.elite === "queen" ? 1 : 0);
  return { ground, crows };
}

/** Everyone a night's plan brings, squads and the elite included. The waves stay in the plan as they come, so it is the same number all night. */
export function pestsOf({ waves }: Pick<Night, "waves">): number {
  return waves.map(countOf).reduce((sum, { ground, crows }) => sum + ground + crows, 0);
}

/** The nearest free spot behind `slug`, further out by its way in, where none of `others` stands. */
function spotBehind(slug: Point, others: readonly Point[]): Point {
  const door = nearest(slug, ALL_ENTRANCES.map(({ x, z, spawn }) => ({ ...spawn, door: { x, z } })));
  const outward = door ? angleTo(door.door, door) : 0;
  const spots = others.map((_, index) => clampToWorld(along(slug, outward, (index + 1) * SLUG_SPACING)));
  return spots.find((spot) => others.every((each) => distance(each, spot) > SLUG_SPACING / 2)) ?? slug;
}

/**
 * Each bloated slug of a wave, all of whose slugs have ids from `first` on, takes the place of the one deepest in the pack, who falls
 * in behind, and goes at the pack's pace: when to pop it is the pair's choice. With no other slug in its wave it stays where it is.
 */
function amidThePack(farm: Farm, first: number): Farm {
  const swelling = farm.slugs.filter(({ id, bloated }) => bloated && id >= first);
  return swelling.reduce<Farm>((now, { id }) => {
    const others = now.slugs.filter((each) => !each.bloated && each.id >= first);
    const depth = (spot: Point) => others.reduce((sum, each) => sum + Math.max(0, BLOATED.radius - distance(each, spot)), 0);
    const [host] = others.toSorted((a, b) => depth(b) - depth(a));
    if (!host) return now;
    const near = others.filter((each) => distance(each, host) <= BLOATED.radius);
    const temper: Temper = near.filter((each) => each.temper === "bold").length * 2 > near.length ? "bold" : "greedy";
    const behind = spotBehind(host, others);
    const slugs = now.slugs.map((each) => (each.id === id ? { ...each, x: host.x, z: host.z, temper } : each === host ? { ...each, ...behind } : each));
    return { ...now, slugs };
  }, farm);
}

/** Brings in the next wave and starts the wait for the one after it. */
function sendWave(moved: Moved, night: Night): Moved {
  const wave = night.waves[night.next];
  if (!wave) return moved;
  const next = night.next + 1;
  const tonight = { ...night, next, countdown: night.waves[next]?.after ?? 0 };
  const first = wave.from[0] ?? "north";
  const slugs = spawnSlugs({ ...moved.farm, tonight }, wave);
  const loose = spawnCrows(spawnLoners(slugs, wave.loners ?? [], first, wave.slugs.length, wave.aside), first, wave.crows);
  const all = (wave.squads ?? []).reduce((now, squad) => spawnSquad(now, squad, wave.aside), loose);
  const farm = spawnElite(amidThePack(all, moved.farm.nextId), wave, first);
  const { ground, crows } = countOf(wave);
  const arrived = { ...farm, slugsToCome: farm.slugsToCome - ground, crowsToCome: farm.crowsToCome - crows };
  return { ...moved, farm: arrived, events: [...moved.events, { type: "waveCame", wave: night.next, from: wave.from }] };
}

/** Counts down to the next wave. It comes early once the farm is nearly clear, after a short warning. */
export function stepWaves(moved: Moved, seconds: number): Moved {
  const night = moved.farm.tonight;
  if (!night || night.next >= night.waves.length) return moved;
  const { slugs, crows, beetles, spitters, moles, harvesters } = moved.farm;
  const wave = night.waves[night.next];
  const hasHadItsTime = night.next === 0 || (wave?.after ?? 0) - night.countdown >= WAVE_SHORTEST_SECONDS;
  const left = slugs.filter((slug) => !slug.full).length + crows.filter((crow) => !crow.full).length + beetles.length + spitters.length + moles.length + harvesters.length;
  const isQuiet = hasHadItsTime && left <= WAVE_LULL_ENEMIES;
  const before = isQuiet ? Math.min(night.countdown, WAVE_WARNING_SECONDS + seconds) : night.countdown;
  const countdown = before - seconds;
  if (countdown <= 1e-9) return sendWave(moved, night);
  const warn = wave && before > WAVE_WARNING_SECONDS && countdown <= WAVE_WARNING_SECONDS;
  const events = warn ? [...moved.events, { type: "waveComing", wave: night.next, from: wave.from, seconds: countdown } as const] : moved.events;
  return { ...moved, farm: { ...moved.farm, tonight: { ...night, countdown } }, events };
}
