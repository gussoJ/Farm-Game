import { strikeEnemy } from "./hits";
import { distance, type Farm, type GameEvent, nearest, type Point, type Shot, type World } from "./state";
import { CROW, SLUG } from "./tuning";

/** Less flying time than this is a rounding leftover, in seconds. */
const LANDED = 1e-9;

interface Target extends Point {
  readonly enemy: "slug" | "crow";
  readonly id: number;
  readonly radius: number;
}

/** Everything this shot could hit. Crows are too quick for turrets. */
function targetsOf({ slugs, crows }: Farm, { slot, struck }: Shot): readonly Target[] {
  const all: Target[] = [
    ...slugs.map(({ id, x, z }) => ({ enemy: "slug" as const, id, x, z, radius: SLUG.radius })),
    ...(slot === null ? [] : crows.map(({ id, x, z }) => ({ enemy: "crow" as const, id, x, z, radius: CROW.radius }))),
  ];
  return all.filter(({ id }) => !struck.includes(id));
}

/** Meters between a point and the straight path of a shot. Checking the whole path stops fast shots skipping through. */
function distanceToPath(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSquared = dx * dx + dz * dz;
  const along = lengthSquared === 0 ? 0 : ((point.x - from.x) * dx + (point.z - from.z) * dz) / lengthSquared;
  const t = Math.min(1, Math.max(0, along));
  return distance(point, { x: from.x + dx * t, z: from.z + dz * t });
}

/** What a shot hits on its way from `from` to `to`. A lobbed one only hits where it lands. */
function hitsOf(from: Shot, to: Shot, targets: readonly Target[]): readonly Target[] {
  const { splash, pierces } = from.gun;
  if (splash > 0) return to.seconds > LANDED ? [] : targets.filter((target) => distance(target, to) <= splash);
  const touched = targets.filter((target) => distanceToPath(target, from, to) <= target.radius);
  if (pierces) return touched;
  const first = nearest(from, touched);
  return first ? [first] : [];
}

/** Moves every shot along, whoever or whatever fired it. */
export function flyShots(world: World, seconds: number): World {
  if (world.shots.length === 0) return world;
  let { farm } = world;
  const events: GameEvent[] = [];
  const shots = world.shots.flatMap((shot) => {
    const { slot, gun, angle, speed } = shot;
    const time = Math.min(shot.seconds, seconds);
    const x = shot.x + Math.cos(angle) * speed * time;
    const z = shot.z + Math.sin(angle) * speed * time;
    const moved = { ...shot, x, z, seconds: shot.seconds - time };
    const hits = hitsOf(shot, moved, targetsOf(farm, shot));
    const hasLanded = moved.seconds <= LANDED;
    if (hasLanded && gun.splash > 0) events.push({ type: "burst", slot, x, z, radius: gun.splash });
    for (const target of hits) {
      const knocked = gun.splash > 0 ? Math.atan2(target.z - z, target.x - x) : angle;
      const struck = strikeEnemy(farm, world.players, target.id, { gun, angle: knocked, slot });
      farm = struck.farm;
      const survived = [...farm.slugs, ...farm.crows].some(({ id }) => id === target.id);
      const { enemy, id } = target;
      events.push({ type: survived ? "hit" : "killed", enemy, id, slot, damage: struck.damage, angle: knocked, x: target.x, z: target.z }, ...struck.events);
    }
    if (hasLanded || (hits.length > 0 && !gun.pierces)) return [];
    return [{ ...moved, struck: [...shot.struck, ...hits.map(({ id }) => id)] }];
  });
  return { ...world, farm, shots, events: [...world.events, ...events] };
}
