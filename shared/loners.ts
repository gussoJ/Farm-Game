// The pests of phase 8 in a night's plan. They stand in for loose slugs, so a new one needs its row in LONERS and nothing else here.
import type { FirstName } from "./book";
import { nextRandom } from "./random";
import type { Farm, LonerId, NightKind, Squad, Temper, Wave } from "./state";
import { type COMES, DIG_NIGHT, LOADED_SHARE, LONERS, MOST_MOLES, QUIET_SHARE, SQUAD_WORTH, TWO_LONERS_FROM_DAY } from "./tuning";

/** Which of them the game has yet. */
export type Comes = typeof COMES;
/** What the pair must have beaten before these come. */
export const OPENED_BY = { loaded: "beaten.harvester", dig: "beaten.mole" } as const satisfies Readonly<Record<"loaded" | "dig", FirstName>>;

/** The kinds a night picks from. A gold sack is no kind of its own: a harvester pest carries it. */
type LonerKind = Exclude<LonerId, "loaded">;
const LONER_KINDS = (Object.keys(LONERS) as LonerId[]).filter((id): id is LonerKind => id !== "loaded");

type Planned = Pick<Farm, "day" | "book">;

/** The kind whose first round this is. That night it comes alone, as a lesson. */
const lessonOn = (day: number, comes: Comes): LonerKind | undefined => LONER_KINDS.find((kind) => comes[kind] && LONERS[kind].fromDay === day);

export function canDig({ day, book }: Planned, comes: Comes): boolean {
  return comes.dig && comes.mole && day >= DIG_NIGHT.fromDay && OPENED_BY.dig in book.firsts && !lessonOn(day, comes);
}

function canLoad({ day, book }: Planned, comes: Comes): boolean {
  return comes.loaded && comes.harvester && day >= LONERS.loaded.fromDay && OPENED_BY.loaded in book.firsts;
}

type Drawn = readonly [ids: readonly LonerId[], random: number];

/** One kind, as many as the night draws, or one on the first night of its round. The first of `isLoaded` harvester pests carries the sack. */
function drawKind(kind: LonerKind, isLesson: boolean, isLoaded: boolean, random: number): Drawn {
  const [value, next] = nextRandom(random);
  const many = isLesson ? 1 : 1 + Math.floor(value * LONERS[kind].perNight);
  return [Array.from({ length: many }, (_, index): LonerId => (isLoaded && index === 0 ? "loaded" : kind)), next];
}

/** Who comes by themselves tonight. A kind's first round is a lesson, with nobody else. */
function drawLoners(farm: Planned, comes: Comes, start: number): Drawn {
  const open = LONER_KINDS.filter((kind) => comes[kind] && farm.day >= LONERS[kind].fromDay);
  if (open.length === 0) return [[], start];
  const lesson = lessonOn(farm.day, comes);
  if (lesson) return drawKind(lesson, true, false, start);
  let random = start;
  const roll = (): number => {
    const [value, next] = nextRandom(random);
    random = next;
    return value;
  };
  const isLoaded = canLoad(farm, comes) && roll() < LOADED_SHARE;
  if (!isLoaded && roll() < QUIET_SHARE) return [[], random];
  let kinds: readonly LonerKind[] = isLoaded ? ["harvester"] : [];
  while (kinds.length < Math.min(open.length, farm.day >= TWO_LONERS_FROM_DAY ? 2 : 1)) {
    const left = open.filter((kind) => !kinds.includes(kind));
    const kind = left[Math.floor(roll() * left.length)];
    if (kind) kinds = [...kinds, kind];
  }
  return kinds.reduce<Drawn>(([ids, state], kind) => {
    const [more, next] = drawKind(kind, false, isLoaded && kind === "harvester", state);
    return [[...ids, ...more], next];
  }, [[], random]);
}

/** How many moles tonight's squads may bring on top of these: never a third, never a kind more than the night may have, and none on a night without any. */
export function molesLeft(farm: Planned, kind: NightKind, loners: readonly LonerId[], comes: Comes): number {
  const others = new Set(loners.filter((id) => id !== "mole").map((id) => (id === "loaded" ? "harvester" : id)));
  const isFull = others.size >= (farm.day >= TWO_LONERS_FROM_DAY ? 2 : 1);
  if (!comes.mole || kind === "dig" || loners.length === 0 || lessonOn(farm.day, comes) || isFull) return 0;
  return LONERS.mole.perNight - loners.filter((id) => id === "mole").length;
}

interface Placed {
  /** Slugs each wave has left to give. */
  readonly counts: readonly number[];
  readonly loners: readonly (readonly LonerId[])[];
  /** The wave a snatch comes with, on a night of two harvester pests that has the slugs for its screen. Null: none does. */
  readonly snatch: number | null;
}

/**
 * Puts one in the wave that has the most slugs to give for it, never the first. A night too small for it goes without. All but a
 * mole leave the last wave alone if they can: the slugs there hunt the players, and a night with fewer of those is a safer one.
 */
function place(placed: Placed, id: LonerId): Placed {
  const { counts, loners } = placed;
  const { worth } = LONERS[id];
  const fits = counts.flatMap((count, wave) => {
    const isFull = id === "mole" && (loners[wave] ?? []).filter((each) => each === "mole").length >= MOST_MOLES;
    return wave > 0 && count >= worth && !isFull ? [{ count, wave }] : [];
  });
  const isLast = ({ wave }: { readonly wave: number }): boolean => id !== "mole" && wave === counts.length - 1;
  const [best] = fits.toSorted((a, b) => Number(isLast(a)) - Number(isLast(b)) || b.count - a.count);
  if (!best) return placed;
  return {
    ...placed,
    counts: counts.map((count, wave) => (wave === best.wave ? count - worth : count)),
    loners: loners.map((ids, wave) => (wave === best.wave ? [...ids, id] : ids)),
  };
}

const isPlainHarvester = (id: LonerId): boolean => id === "harvester";

/** Two harvester pests come together as a snatch, in the first wave between the opening and the last that has the slugs for one, and take its worth from it. The rest come by themselves. */
function placeAll(counts: readonly number[], ids: readonly LonerId[]): Placed {
  const none: Placed = { counts, loners: counts.map(() => []), snatch: null };
  const snatch = counts.findIndex((count, wave) => wave > 0 && wave < counts.length - 1 && count >= SQUAD_WORTH.snatch);
  if (ids.filter(isPlainHarvester).length < 2 || snatch < 0) return ids.reduce(place, none);
  const left = counts.map((count, wave) => (wave === snatch ? count - SQUAD_WORTH.snatch : count));
  return ids.filter((id) => !isPlainHarvester(id)).reduce(place, { ...none, counts: left, snatch });
}

/** Tonight's pests of phase 8, wave by wave, and the slugs each wave has left once they have taken their worth: a night never grows. See `withoutWorth`. */
export function withLoners(farm: Planned, kind: NightKind, counts: readonly number[], random: number, comes: Comes): Placed & { readonly random: number } {
  const slugs = counts.reduce((sum, count) => sum + count, 0);
  const moles = Math.max(1, Math.round((slugs * DIG_NIGHT.moles) / LONERS.mole.worth));
  const [ids, next] = kind === "dig" ? [Array.from({ length: moles }, () => "mole" as const), random] : drawLoners(farm, comes, random);
  return { ...placeAll(counts, ids), random: next };
}

/** What the pests of phase 8 in a wave, its squads' too, stand in for. */
export const worthIn = ({ loners = [], squads = [] }: Wave): number => [...loners, ...squads.flatMap((squad) => squad.loners ?? [])].reduce((sum, id) => sum + LONERS[id].worth, 0);

const isEmpty = ({ slugs, crows, beetles, spitters, loners = [] }: Squad): boolean => slugs.length + crows + beetles + spitters + loners.length === 0;

/** Slugs of these squads that `isTaken` names go, as long as any are owed; what is still owed comes back with the squads. */
function takeFrom(squads: readonly Squad[], owed: number, isTaken: (temper: Temper, squad: Squad) => boolean): readonly [readonly Squad[], number] {
  let left = owed;
  const kept = squads.map((squad) => ({ ...squad, slugs: squad.slugs.filter((temper) => !(left > 0 && isTaken(temper, squad) && left--)) }));
  return [kept, left];
}

/**
 * The wave without the slugs its pests of phase 8 stand in for. Those come for the crops, so slugs on their way to a crop go first, the
 * loose ones before a squad's, then loose crows, and the hunters late: a night with a mole in it must not be a safer one. What follows a
 * tunnel's beetle stays as long as there is anyone else, and so does a heist, whose crows count as slugs here as everywhere. A snatch
 * brings its own screen, which others make way for too.
 */
export function withoutWorth(wave: Wave): Wave {
  const screen = (wave.squads ?? []).reduce((sum, { kind, slugs }) => sum + (kind === "snatch" ? slugs.length : 0), 0);
  const owed = worthIn(wave) + screen;
  if (owed === 0) return wave;
  const eaters = wave.slugs.filter((temper) => temper !== "bold");
  const hunters = wave.slugs.length - eaters.length;
  const fromEaters = Math.min(owed, eaters.length);
  const [first, afterSquads] = takeFrom(wave.squads ?? [], owed - fromEaters, (temper, { kind }) => temper !== "bold" && kind !== "tunnel" && kind !== "snatch");
  const fromCrows = Math.min(afterSquads, wave.crows);
  const fromHunters = Math.min(afterSquads - fromCrows, hunters);
  let left = afterSquads - fromCrows - fromHunters;
  const grounded = first.map((squad) => {
    const crows = Math.max(0, squad.crows - left);
    left -= squad.crows - crows;
    return { ...squad, crows };
  });
  const [squads] = takeFrom(grounded, left, () => true);
  let [eatersOff, huntersOff] = [fromEaters, fromHunters];
  const slugs = wave.slugs.filter((temper) => (temper === "bold" ? huntersOff-- <= 0 : eatersOff-- <= 0));
  return { ...wave, slugs, crows: wave.crows - fromCrows, squads: squads.filter((squad) => !isEmpty(squad)) };
}
