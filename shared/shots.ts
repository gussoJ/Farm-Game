import { strikeEnemy } from "./hits";
import type { Box } from "./movement";
import { enemiesSeenBy } from "./past";
import { beetleRadius } from "./beetles";
import { distance, type EnemyKind, type Farm, type GameEvent, nearest, type Point, type Shot, type World } from "./state";
import { CROW, SLUG, SPITTER } from "./tuning";
import { WORLD_OBSTACLES } from "./world";

/** What a seed, bolt or turret pellet cannot fly through. Walls are low enough to shoot over. */
const SHOT_STOPPERS: readonly Box[] = WORLD_OBSTACLES.filter(({ stopsShots }) => stopsShots);

/** Less flying time than this is a rounding leftover, in seconds. */
const LANDED = 1e-9;

interface Target extends Point {
  readonly enemy: EnemyKind;
  readonly id: number;
  readonly radius: number;
}

/**
 * Everything this shot could hit, where its shooter sees it: a player sees enemies a moment late. Crows are too quick for turrets.
 */
function targetsOf({ slugs, crows, beetles, spitters }: Farm, { slot, struck }: Shot, seen: ReadonlyMap<number, Point>): readonly Target[] {
  const at = (enemy: Point & { readonly id: number }): Point => seen.get(enemy.id) ?? enemy;
  const all: Target[] = [
    ...slugs.map((slug) => ({ enemy: "slug" as const, id: slug.id, ...at(slug), radius: SLUG.radius })),
    // High up, crows are out of reach.
    ...(slot === null ? [] : crows.filter(({ height }) => height < CROW.reachHeight).map((crow) => ({ enemy: "crow" as const, id: crow.id, ...at(crow), radius: CROW.radius }))),
    ...beetles.map((beetle) => ({ enemy: "beetle" as const, id: beetle.id, ...at(beetle), radius: beetleRadius(beetle) })),
    ...spitters.map((spitter) => ({ enemy: "spitter" as const, id: spitter.id, ...at(spitter), radius: SPITTER.radius })),
  ];
  return all.filter(({ id }) => !struck.includes(id));
}

/** How far along the way from `from` to `to` it first meets something solid that stops shots, from 0 to 1, or null. */
export function blockedAlong(from: Point, to: Point, solids: readonly Box[] = SHOT_STOPPERS): number | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const entries = solids.flatMap((box) => {
    const [x0, x1] = slab(from.x, dx, box.x, box.halfWidth);
    const [z0, z1] = slab(from.z, dz, box.z, box.halfDepth);
    const enter = Math.max(x0, z0, 0);
    return enter <= Math.min(x1, z1, 1) ? [enter] : [];
  });
  return entries.length > 0 ? Math.min(...entries) : null;
}

/** When a straight path is between the two sides of a box along one axis, as shares of the path. */
function slab(start: number, change: number, middle: number, half: number): readonly [number, number] {
  if (change === 0) return Math.abs(start - middle) <= half ? [-Infinity, Infinity] : [Infinity, -Infinity];
  const a = (middle - half - start) / change;
  const b = (middle + half - start) / change;
  return a < b ? [a, b] : [b, a];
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

/** A level 3 bolt that killed flies on once from the kill to the nearest enemy it has not struck, if one is near. */
function bounce(farm: Farm, shot: Shot, kill: Target, seen: ReadonlyMap<number, Point>): { readonly shot: Shot; readonly to: Point } | null {
  const reach = shot.gun.ricochet ?? 0;
  const next = nearest(kill, targetsOf(farm, shot, seen).filter((each) => distance(kill, each) <= reach));
  if (!next) return null;
  const from = { x: kill.x, z: kill.z };
  const angle = Math.atan2(next.z - from.z, next.x - from.x);
  // A little past the target, so it is not stopped short by rounding.
  const seconds = (distance(from, next) + next.radius) / shot.speed;
  return { shot: { ...shot, ...from, from, angle, seconds, gun: { ...shot.gun, ricochet: 0 } }, to: { x: next.x, z: next.z } };
}

/** A level 3 mortar's tomato leaves pulp where it bursts. */
function splatter(farm: Farm, { gun }: Shot, at: Point): Farm {
  if (!gun.pulp) return farm;
  const patch = { id: farm.nextId, kind: "pulp" as const, radius: gun.splash, seconds: gun.pulp, dries: farm.secondsLeft - gun.pulp, x: at.x, z: at.z };
  return { ...farm, patches: [...farm.patches, patch], nextId: farm.nextId + 1 };
}

/** Moves every shot along, whoever or whatever fired it. */
export function flyShots(world: World, seconds: number): World {
  if (world.shots.length === 0) return world;
  let { farm } = world;
  const events: GameEvent[] = [];
  const bounces: Shot[] = [];
  const seenBy = new Map<Shot["slot"], ReadonlyMap<number, Point>>();
  const sight = (slot: Shot["slot"]) => seenBy.get(slot) ?? seenBy.set(slot, enemiesSeenBy(world, slot)).get(slot) ?? new Map();
  const shots = world.shots.flatMap((shot) => {
    const { slot, gun, angle, speed } = shot;
    const time = Math.min(shot.seconds, seconds);
    const wanted = { x: shot.x + Math.cos(angle) * speed * time, z: shot.z + Math.sin(angle) * speed * time };
    // Lobbed shots fly over everything.
    const blocked = gun.splash > 0 ? null : blockedAlong(shot, wanted);
    const share = blocked ?? 1;
    const x = shot.x + (wanted.x - shot.x) * share;
    const z = shot.z + (wanted.z - shot.z) * share;
    const moved = { ...shot, x, z, seconds: blocked === null ? shot.seconds - time : 0 };
    const hits = hitsOf(shot, moved, targetsOf(farm, shot, sight(slot)));
    const hasLanded = moved.seconds <= LANDED;
    if (blocked !== null && hits.length === 0) events.push({ type: "blocked", slot, x, z });
    if (hasLanded && gun.splash > 0) {
      events.push({ type: "burst", slot, x, z, radius: gun.splash });
      farm = splatter(farm, shot, moved);
    }
    const struckNow = [...shot.struck, ...hits.map(({ id }) => id)];
    for (const target of hits) {
      const knocked = gun.splash > 0 ? Math.atan2(target.z - z, target.x - x) : angle;
      const struck = strikeEnemy(farm, world.players, target.id, { gun, angle: knocked, slot, from: shot.from });
      farm = struck.farm;
      const survived = [...farm.slugs, ...farm.crows, ...farm.beetles, ...farm.spitters].some(({ id }) => id === target.id);
      const { enemy, id } = target;
      const { damage, poise, weak, armored } = struck;
      events.push({ type: survived ? "hit" : "killed", enemy, id, slot, damage, poise, weak, armored, angle: knocked, x: target.x, z: target.z }, ...struck.events);
      const next = survived ? null : bounce(farm, { ...moved, struck: struckNow }, target, sight(slot));
      if (next) {
        bounces.push(next.shot);
        events.push({ type: "ricochet", from: next.shot.from, to: next.to, ...next.shot.from });
      }
    }
    if (hasLanded || (hits.length > 0 && !gun.pierces)) return [];
    return [{ ...moved, struck: struckNow }];
  });
  return { ...world, farm, shots: [...shots, ...bounces], events: [...world.events, ...events] };
}
