import { beetleHp } from "./beetles";
import { angleTo } from "./enemies";
import { nextRandom } from "./random";
import type { Beetle, Crow, EliteId, EntranceId, Farm, NightKind, Point, Spitter, Squad, SquadKind, Temper } from "./state";
import { BAIT_LATE, BEETLE, ELITE_EVERY, LONERS, MOST_BEETLES, MOST_SPITTERS, QUEEN, SNATCH_LATE, SPITTER, SQUAD_WORTH, SQUADS_FROM_DAY, SQUADS_PER_WAVE } from "./tuning";

/** The first day each squad can come: spitters from day 4, beetles from day 5. */
const FROM_DAY: Readonly<Record<SquadKind, number>> = {
  heist: SQUADS_FROM_DAY,
  crossfire: SPITTER.fromDay,
  screen: SPITTER.fromDay,
  ram: BEETLE.fromDay,
  bait: BEETLE.fromDay,
  // The round before is the mole's own lesson, alone.
  tunnel: LONERS.mole.fromDay + 1,
  snatch: LONERS.harvester.fromDay,
};

/**
 * What each kind of night leans on: a swarm has a spitter behind it, a hunt a thief while the hunters keep you busy,
 * a siege its battering rams, either with a mole behind them later on. Later squads come from all of them.
 */
const FAVOURED: Readonly<Record<NightKind, readonly SquadKind[]>> = {
  swarm: ["screen"],
  pincer: ["ram", "tunnel"],
  raid: ["heist"],
  hunt: ["heist"],
  siege: ["ram", "crossfire", "tunnel"],
  // Moles and shy slugs, and nobody else.
  dig: [],
};
const ALL: readonly SquadKind[] = ["ram", "crossfire", "heist", "bait", "screen", "tunnel"];
/** Days from which the later waves bring their most squads. */
const FULL_SQUADS_DAY = 7;

/** The elite that ends tonight: Old Ironback on day 5, 15, 25..., the Magpie Queen on day 10, 20... */
export function eliteOf(day: number): EliteId | undefined {
  if (day % ELITE_EVERY !== 0) return undefined;
  return (day / ELITE_EVERY) % 2 === 1 ? "ironback" : "queen";
}

/** Squads grow in two steps: a lesson until the day before they come grown, then one member more, then full. */
type Size = "lesson" | "grown" | "full";
const sizeOn = (day: number): Size => (day >= FULL_SQUADS_DAY ? "full" : day === FULL_SQUADS_DAY - 1 ? "grown" : "lesson");

/**
 * The squad of `kind` coming through `ways`, its slugs taken from the `slugs` the wave has to spare. On the first night
 * of its kind it comes smaller, as a lesson: one spitter, or a beetle with two slugs; see `sizeOn`.
 */
function build(kind: SquadKind, ways: readonly EntranceId[], slugs: number, size: Size = "full"): readonly Squad[] {
  const [first = "north", second = first] = ways;
  const none = { slugs: [] as readonly Temper[], beetles: 0, spitters: 0, crows: 0, late: 0 };
  const take = (count: number, temper: Temper): readonly Temper[] => Array.from({ length: Math.min(count, slugs) }, () => temper);
  const spitters = size === "full" ? 2 : 1;
  const escort = size === "lesson" ? 2 : 3;
  const shield = size === "grown" ? 4 : 3;
  if (kind === "ram") return [{ ...none, kind, from: first, beetles: 1 }, { ...none, kind, from: first, slugs: take(escort, "greedy"), late: 2 }];
  // The ram's beetle and its slugs, and a mole that comes up behind whoever holds the wall against them.
  if (kind === "tunnel") return [{ ...none, kind, from: first, beetles: 1 }, { ...none, kind, from: first, slugs: take(escort, "greedy"), late: 2 }, { ...none, kind, from: second, loners: ["mole"] }];
  if (kind === "crossfire") return [{ ...none, kind, from: second, slugs: take(shield, "bold") }, { ...none, kind, from: second, spitters, late: 3 }];
  if (kind === "screen") return [{ ...none, kind, from: first, slugs: take(shield, "shy") }, { ...none, kind, from: first, spitters, late: 3 }];
  if (kind === "bait") return [{ ...none, kind, from: first, beetles: 1 }, { ...none, kind, from: second, slugs: take(size === "full" ? 4 : escort, "bold"), late: BAIT_LATE }];
  return [{ ...none, kind, from: second, crows: Math.min(2, slugs) }];
}

/**
 * Two harvester pests behind a screen of shy slugs. It is not drawn with the others: it is how two harvester pests come on a night
 * that has two, see loners.ts.
 */
export function snatchFrom(from: EntranceId): readonly Squad[] {
  const none = { kind: "snatch", from, slugs: [], beetles: 0, spitters: 0, crows: 0, late: 0 } as const;
  const slugs = SQUAD_WORTH.snatch - 2 * LONERS.harvester.worth;
  return [{ ...none, slugs: Array.from({ length: slugs }, () => "shy" as const) }, { ...none, loners: ["harvester", "harvester"], late: SNATCH_LATE }];
}

/** Which squads may come on `day`: a bait needs two ways in, a tunnel one more mole, and none may break the caps. */
function allowed(day: number, ways: readonly EntranceId[], beetles: number, spitters: number, moles: number): readonly SquadKind[] {
  return ALL.filter((kind) => {
    if (day < FROM_DAY[kind] || (kind === "bait" && ways.length < 2)) return false;
    if (kind === "tunnel" && moles < 1) return false;
    const extra = build(kind, ways, 0, sizeOn(day)).reduce((sum, squad) => ({ beetles: sum.beetles + squad.beetles, spitters: sum.spitters + squad.spitters }), { beetles: 0, spitters: 0 });
    return beetles + extra.beetles <= MOST_BEETLES && spitters + extra.spitters <= MOST_SPITTERS;
  });
}

interface Picked {
  readonly squads: readonly Squad[];
  /** Slugs the squads took from the wave. */
  readonly slugs: number;
  readonly last: SquadKind | undefined;
  /** Moles the squads brought. */
  readonly moles: number;
  readonly random: number;
}

/**
 * The squads of wave `index`: none before day 4 or in the first wave, then one or two, and two or three at the end.
 * The first is the night's own; no squad twice in a row. `moles`: how many may still come in this wave's squads.
 */
export function squadsFor(day: number, kind: NightKind, index: number, ways: readonly EntranceId[], slugs: number, before: Pick<Picked, "last" | "random">, moles = 0): Picked {
  const [fewest, most] = SQUADS_PER_WAVE[index] ?? [0, 0];
  // The first squad night is a lesson: one squad a wave at most.
  const count = day < SQUADS_FROM_DAY || kind === "dig" ? 0 : day === SQUADS_FROM_DAY ? Math.min(1, fewest) : day >= FULL_SQUADS_DAY ? most : fewest;
  let picked: Picked = { squads: [], slugs: 0, moles: 0, last: before.last, random: before.random };
  for (let made = 0; made < count; made += 1) {
    const beetles = picked.squads.reduce((sum, squad) => sum + squad.beetles, 0);
    const spitters = picked.squads.reduce((sum, squad) => sum + squad.spitters, 0);
    const fits = allowed(day, ways, beetles, spitters, moles - picked.moles);
    const options = fits.filter((each) => each !== picked.last);
    // The night's own squad comes in every wave, even twice in a row.
    const favoured = made === 0 ? fits.filter((each) => FAVOURED[kind].includes(each)) : [];
    const pool = favoured.length > 0 ? favoured : options;
    const [value, random] = nextRandom(picked.random);
    const choice = pool[Math.floor(value * pool.length)];
    if (!choice) return { ...picked, random };
    const squads = build(choice, ways, slugs - picked.slugs, sizeOn(day));
    // Crows of a heist count as slugs, so the night eats no more than its crops allow.
    const taken = squads.reduce((sum, squad) => sum + squad.slugs.length + squad.crows, 0);
    picked = { squads: [...picked.squads, ...squads], slugs: picked.slugs + taken, moles: picked.moles + Number(choice === "tunnel"), last: choice, random };
  }
  return picked;
}

/** Where the `index`th of a squad starts: out beyond its way in, `back` meters further for those who come late. */
export type SpotOf = (from: EntranceId, index: number, back: number) => Point;

export function spawnBeetle(farm: Farm, at: Point, elite: boolean): Farm {
  const hp = beetleHp(farm.day, elite);
  const beetle: Beetle = { ...at, id: farm.nextId, hp, maxHp: hp, act: "march", since: 0, angle: angleTo(at, { x: 0, z: 0 }), slowed: 0, elite, charges: 0, crowded: 0, foe: null };
  return { ...farm, nextId: farm.nextId + 1, beetles: [...farm.beetles, beetle] };
}

export function spawnSpitter(farm: Farm, at: Point): Farm {
  const spitter: Spitter = { ...at, id: farm.nextId, hp: SPITTER.hp, maxHp: SPITTER.hp, act: "creep", since: 0, angle: angleTo(at, { x: 0, z: 0 }), slowed: 0, foe: null };
  return { ...farm, nextId: farm.nextId + 1, spitters: [...farm.spitters, spitter] };
}

/** The Magpie Queen, a big crow with crows of her own to call. */
export function queenAt(id: number, at: Point, height: number): Crow {
  return { ...at, id, hp: QUEEN.hp, height, act: "arrive", since: 0, angle: angleTo(at, { x: 0, z: 0 }), target: null, loot: null, scares: 0, full: false, slowed: 0, queen: true, marks: [], called: false };
}

/** Beetles and spitters of a squad, as many as the caps on the farm at once allow. Old Ironback is one more beetle. */
export function spawnHeavies(farm: Farm, squad: Squad, spotOf: SpotOf, back: number): Farm {
  const beetles = Math.min(squad.beetles, Math.max(0, MOST_BEETLES - farm.beetles.length));
  const spitters = Math.min(squad.spitters, Math.max(0, MOST_SPITTERS - farm.spitters.length));
  const withBeetles = Array.from({ length: beetles }).reduce<Farm>((now, _, index) => spawnBeetle(now, spotOf(squad.from, index, back), false), farm);
  // Those the caps keep away do not come at all; the wave counts them as come.
  return Array.from({ length: spitters }).reduce<Farm>((now, _, index) => spawnSpitter(now, spotOf(squad.from, index, back)), withBeetles);
}
