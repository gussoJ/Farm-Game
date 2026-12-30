import { squareCenter } from "./field";
import { isMarked, tagged } from "./wounds";
import { distance, type Farm, type GameEvent, type Gun, mapChanged, nearest, type Shot, type Structure, type World } from "./state";
import { BLUEPRINT_EFFECTS, BOLT_THROWER, CROSSBOW, CROW_RATTLE, KNOCKBACK, MORTAR, MORTAR_TURRET, TURRET } from "./tuning";

/** What a turret is made to do: one job each. On a structure, a scarecrow turret leaves it out. */
export type TurretMake = "scarecrow" | "mortar" | "bolt" | "rattle";

export const makeOf = ({ make }: Pick<Structure, "make">): TurretMake => make ?? "scarecrow";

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

/** Shoots the nearest slug, beetle or spitter it can see. Grumpy, it sees less far and its shots shove. */
function shoot(farm: Farm, turret: Structure): Turn | null {
  const isGrumpy = farm.fitted.turret === "grumpy";
  const range = isGrumpy ? BLUEPRINT_EFFECTS.grumpy.range : TURRET.range;
  const post = squareCenter(turret.square);
  const target = nearest(post, [...farm.slugs, ...farm.beetles, ...farm.spitters]);
  if (!target || distance(post, target) > range) return null;
  const angle = Math.atan2(target.z - post.z, target.x - post.x);
  const shot: Shot = { ...post, from: post, slot: null, gun: isGrumpy ? GRUMPY_GUN : TURRET_GUN, angle, speed: TURRET.speed, seconds: range / TURRET.speed, struck: [] };
  return { farm, turret: { ...turret, cooldown: TURRET.cooldown }, shots: [shot], events: [{ type: "turretShot", turret: turret.id, ...post, angle }] };
}

/** Each turret that is ready does its one thing. Crows are up to the players, unless the turrets are watchmen. */
export function fireTurrets(world: World, seconds: number): World {
  let { farm } = world;
  const shots: Shot[] = [];
  const events: GameEvent[] = [];
  const structures = mapChanged(farm.structures, (turret) => {
    if (turret.kind !== "turret") return turret;
    const cooldown = Math.max(0, turret.cooldown - seconds);
    const turn = cooldown > 0 ? null : farm.fitted.turret === "watchman" ? watch(farm, turret) : shoot(farm, turret);
    if (!turn) return cooldown === turret.cooldown ? turret : { ...turret, cooldown };
    ({ farm } = turn);
    shots.push(...turn.shots);
    events.push(...turn.events);
    return turn.turret;
  });
  if (structures === farm.structures) return world;
  return { ...world, farm: { ...farm, structures }, shots: [...world.shots, ...shots], events: [...world.events, ...events] };
}
