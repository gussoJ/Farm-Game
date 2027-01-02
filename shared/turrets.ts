import { squareCenter, tileCenter } from "./field";
import { strikeEnemy } from "./hits";
import { isUp } from "./moles";
import { isMarked, tagged } from "./wounds";
import { type Buildable, type CrowAct, distance, type Farm, type GameEvent, type Gun, mapChanged, nearest, type Point, type Shot, type Structure, type TechId, type World } from "./state";
import { BLUEPRINT_EFFECTS, BOLT_THROWER, CROSSBOW, CROW_RATTLE, KNOCKBACK, MORTAR, MORTAR_TURRET, TURRET } from "./tuning";

/** What a turret is made to do: one job each. On a structure, a scarecrow turret leaves it out. */
export type TurretMake = "scarecrow" | "mortar" | "bolt" | "rattle";

export const makeOf = ({ make }: Pick<Structure, "make">): TurretMake => make ?? "scarecrow";

/** What each make is held, bought and counted as: one name for the thing in hand and the tech that owns it. */
export const TURRET_ITEMS = { scarecrow: "turret", mortar: "mortarTurret", bolt: "boltThrower", rattle: "crowRattle" } as const satisfies Readonly<Record<TurretMake, Buildable & TechId>>;
export type TurretItem = (typeof TURRET_ITEMS)[TurretMake];

const MAKES = Object.keys(TURRET_ITEMS) as readonly TurretMake[];

/** The make this is held to set down, or null for anything that is no turret. */
export const makeOfItem = (item: Buildable): TurretMake | null => MAKES.find((make) => TURRET_ITEMS[make] === item) ?? null;

const [SHELL] = MORTAR.levels;
const [BOLT] = CROSSBOW.levels;
/** No turret staggers, and a new make shoves no harder than a seed: throwing a pest off its meal or out of a pack stays with the players. */
const MILD = { poise: TURRET.poise, push: KNOCKBACK.seed } as const;
const TURRET_GUN: Gun = { pierces: false, splash: 0, slowSeconds: 0, ...TURRET };
const GRUMPY_GUN: Gun = { ...TURRET_GUN, push: BLUEPRINT_EFFECTS.grumpy.push };
const SHELL_GUN: Gun = { damage: SHELL.damage, cooldown: MORTAR_TURRET.cooldown, pierces: false, splash: SHELL.splash, slowSeconds: SHELL.slowSeconds, armored: MORTAR.armored, ...MILD };
const BOLT_GUN: Gun = { damage: BOLT.damage, cooldown: BOLT_THROWER.cooldown, pierces: true, splash: 0, slowSeconds: 0, armored: BOLT_THROWER.armored, ...MILD };
/** A clap is a hit that hurts and shoves nothing, so a crow takes it as it takes any hit. */
const CLAP: Gun = { damage: 0, cooldown: CROW_RATTLE.cooldown, pierces: false, splash: 0, slowSeconds: 0, poise: TURRET.poise, push: 0 };
/** How each make's shot behaves, before a blueprint: the weapon it is made from at level 1, firing half as fast. */
export const TURRET_GUNS: Readonly<Record<TurretMake, Gun>> = { scarecrow: TURRET_GUN, mortar: SHELL_GUN, bolt: BOLT_GUN, rattle: CLAP };

/** What one turret did this tick. */
interface Turn {
  readonly farm: Farm;
  readonly turret: Structure;
  readonly shots: readonly Shot[];
  readonly events: readonly GameEvent[];
}

/** Everything a turret looks for on the ground: a mole only while it is up, and never a gold sack, which pays nobody but the pair. */
const groundOf = ({ slugs, beetles, spitters, moles, harvesters }: Farm): readonly Point[] => [...slugs, ...beetles, ...spitters, ...moles.filter(isUp), ...harvesters.filter(({ loaded }) => !loaded)];

/** The watchman hurts nothing: it marks the nearest crow it can see that is not marked yet, however high it flies. */
function watch(farm: Farm, turret: Structure): Turn | null {
  const post = squareCenter(turret.square);
  const unmarked = farm.crows.filter((crow) => !isMarked(farm, crow) && distance(post, crow) <= TURRET.range);
  const crow = nearest(post, unmarked);
  if (!crow) return null;
  const marked = tagged(farm, "crow", crow, null, BLUEPRINT_EFFECTS.watchmanSeconds);
  const crows = farm.crows.map((each) => (each === crow ? marked.enemy : each));
  return { farm: { ...farm, crows }, turret: { ...turret, cooldown: TURRET.cooldown }, shots: [], events: marked.events };
}

/** What a shot from a turret says, for its picture and its sound: which make, from where, which way and how far. */
const firedFrom = ({ id, square, make }: Structure, angle: number, meters: number): GameEvent => ({ type: "turretShot", turret: id, ...(make && { make }), ...squareCenter(square), angle, distance: meters });

/** A straight shot from a turret at the nearest of `targets` within `range` meters, flying that far. Null with none there. */
function shootAt(farm: Farm, turret: Structure, targets: readonly Point[], gun: Gun, range: number, speed: number): Turn | null {
  const post = squareCenter(turret.square);
  const target = nearest(post, targets);
  if (!target || distance(post, target) > range) return null;
  const angle = Math.atan2(target.z - post.z, target.x - post.x);
  const shot: Shot = { ...post, from: post, slot: null, gun, angle, speed, seconds: range / speed, struck: [] };
  return { farm, turret: { ...turret, cooldown: gun.cooldown }, shots: [shot], events: [firedFrom(turret, angle, range)] };
}

/** Shoots the nearest pest on the ground it can see. Grumpy, it sees less far and its shots shove. */
function shoot(farm: Farm, turret: Structure): Turn | null {
  const isGrumpy = farm.fitted.turret === "grumpy";
  return shootAt(farm, turret, groundOf(farm), isGrumpy ? GRUMPY_GUN : TURRET_GUN, isGrumpy ? BLUEPRINT_EFFECTS.grumpy.range : TURRET.range, TURRET.speed);
}

/** The bolt thrower has eyes only for what stops turrets: the nearest beetle or spitter. Whatever stands in the bolt's way is hit all the same. */
const throwBolt = (farm: Farm, turret: Structure): Turn | null =>
  shootAt(farm, turret, [...farm.beetles, ...farm.spitters], BOLT_GUN, BOLT_THROWER.range, CROSSBOW.speed);

/**
 * Where a shell catches most: on the ground enemy with the most others inside one burst, among those it can reach.
 * Null with fewer than a pack there, so one or two alone are never worth a shell.
 */
function packSpot(farm: Farm, post: Point): Point | null {
  const { nearest: least, range, pack } = MORTAR_TURRET;
  const ground = groundOf(farm);
  let best: { readonly spot: Point; readonly caught: number } | null = null;
  for (const spot of ground) {
    const gap = distance(post, spot);
    if (gap < least || gap > range) continue;
    const caught = ground.filter((each) => distance(each, spot) <= SHELL.splash).length;
    if (!best || caught > best.caught) best = { spot, caught };
  }
  return best && best.caught >= pack ? best.spot : null;
}

/** The mortar turret lobs a shell at where a pack stands now, so whatever is quick has moved on when it lands. */
function lob(farm: Farm, turret: Structure): Turn | null {
  const post = squareCenter(turret.square);
  const spot = packSpot(farm, post);
  if (!spot) return null;
  const meters = distance(post, spot);
  const angle = Math.atan2(spot.z - post.z, spot.x - post.x);
  const shot: Shot = { ...post, from: post, slot: null, gun: SHELL_GUN, angle, speed: meters / MORTAR.flightSeconds, seconds: MORTAR.flightSeconds, struck: [] };
  return { farm, turret: { ...turret, cooldown: SHELL_GUN.cooldown }, shots: [shot], events: [firedFrom(turret, angle, meters)] };
}

/** What a crow does between picking a crop and having it. */
const MARKING: ReadonlySet<CrowAct> = new Set(["mark", "dive", "peck"]);

/**
 * The rattle claps at one crow that has picked a crop near it, however high the crow flies: scared as by a hit, and not hurt.
 * The Queen does not scare, so no clap is wasted on her.
 */
function clap(farm: Farm, turret: Structure): Turn | null {
  const post = squareCenter(turret.square);
  const marking = farm.crows.filter(({ queen, act, target }) => !queen && MARKING.has(act) && target !== null && distance(post, tileCenter(target)) <= CROW_RATTLE.range);
  const crow = nearest(post, marking);
  if (!crow) return null;
  const struck = strikeEnemy(farm, [], crow.id, { gun: CLAP, angle: Math.atan2(crow.z - post.z, crow.x - post.x), slot: null });
  const said: GameEvent = { type: "rattled", turret: turret.id, crow: crow.id, ...post };
  return { farm: struck.farm, turret: { ...turret, cooldown: CLAP.cooldown }, shots: [], events: [said, ...struck.events] };
}

/** What a ready turret of each make does, or null with nothing to do. Only the scarecrow turrets hold a blueprint. */
const TURNS: Readonly<Record<TurretMake, (farm: Farm, turret: Structure) => Turn | null>> = {
  scarecrow: (farm, turret) => (farm.fitted.turret === "watchman" ? watch(farm, turret) : shoot(farm, turret)),
  mortar: lob,
  bolt: throwBolt,
  rattle: clap,
};

/** Each turret that is ready does the one thing its make is for. */
export function fireTurrets(world: World, seconds: number): World {
  let { farm } = world;
  const shots: Shot[] = [];
  const events: GameEvent[] = [];
  const structures = mapChanged(farm.structures, (turret) => {
    if (turret.kind !== "turret") return turret;
    const cooldown = Math.max(0, turret.cooldown - seconds);
    const turn = cooldown > 0 ? null : TURNS[makeOf(turret)](farm, turret);
    if (!turn) return cooldown === turret.cooldown ? turret : { ...turret, cooldown };
    ({ farm } = turn);
    shots.push(...turn.shots);
    events.push(...turn.events);
    return turn.turret;
  });
  if (structures === farm.structures) return world;
  return { ...world, farm: { ...farm, structures }, shots: [...world.shots, ...shots], events: [...world.events, ...events] };
}
