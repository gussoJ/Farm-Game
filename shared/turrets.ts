import { squareCenter } from "./field";
import { isMarked, tagged } from "./wounds";
import { distance, type Farm, type GameEvent, type Gun, mapChanged, nearest, type Shot, type Structure, type World } from "./state";
import { BLUEPRINT_EFFECTS, TURRET } from "./tuning";

const TURRET_GUN: Gun = { pierces: false, splash: 0, slowSeconds: 0, ...TURRET };
const GRUMPY_GUN: Gun = { ...TURRET_GUN, push: BLUEPRINT_EFFECTS.grumpy.push };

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
