import { strikeEnemy, withEnemy } from "./hits";
import { woundFor } from "./wounds";
import type { Box } from "./movement";
import { enemiesSeenBy } from "./past";
import { beetleRadius } from "./beetles";
import { isUp } from "./moles";
import { distance, type EnemyKind, type Farm, type GameEvent, type Gun, type Mole, nearest, type Player, type Point, type Seen, type Shot, type World } from "./state";
import { BLUEPRINT_EFFECTS, BLUNDERBUSS, CROW, HARVESTER, KNOCKBACK, MOLE, SHOOTER, SKILLS, SLUG, SPITTER } from "./tuning";
import { WORLD_OBSTACLES } from "./world";

/** What a seed, bolt or turret pellet cannot fly through. Walls are low enough to shoot over. */
const SHOT_STOPPERS: readonly Box[] = WORLD_OBSTACLES.filter(({ stopsShots }) => stopsShots);

/** Less flying time than this is a rounding leftover, in seconds. */
const LANDED = 1e-9;

interface Target extends Point {
  readonly enemy: EnemyKind;
  readonly id: number;
  readonly radius: number;
  /** A mole under the ground: a burst pushes it up, and nothing clings to it. */
  readonly under?: true;
}

/**
 * Everything this shot could hit, where its shooter sees it: a player sees enemies a moment late. Crows are too quick for turrets.
 * A mole counts as up or under as its shooter saw it, and under the ground only a burst finds it.
 */
function targetsOf({ slugs, crows, beetles, spitters, moles, harvesters }: Farm, { slot, struck, gun }: Shot, seen: ReadonlyMap<number, Seen>): readonly Target[] {
  const at = (enemy: Point & { readonly id: number }): Point => {
    const { x, z } = seen.get(enemy.id) ?? enemy;
    return { x, z };
  };
  const isUnder = (mole: Mole): boolean => (seen.has(mole.id) ? seen.get(mole.id)?.under === true : !isUp(mole));
  const all: Target[] = [
    ...slugs.map((slug) => ({ enemy: "slug" as const, id: slug.id, ...at(slug), radius: SLUG.radius })),
    // High up, crows are out of reach.
    ...(slot === null ? [] : crows.filter(({ height }) => height < CROW.reachHeight).map((crow) => ({ enemy: "crow" as const, id: crow.id, ...at(crow), radius: CROW.radius }))),
    ...beetles.map((beetle) => ({ enemy: "beetle" as const, id: beetle.id, ...at(beetle), radius: beetleRadius(beetle) })),
    ...spitters.map((spitter) => ({ enemy: "spitter" as const, id: spitter.id, ...at(spitter), radius: SPITTER.radius })),
    ...moles.filter((mole) => gun.splash > 0 || !isUnder(mole)).map((mole) => ({ enemy: "mole" as const, id: mole.id, ...at(mole), radius: MOLE.radius, ...(isUnder(mole) && { under: true as const }) })),
    ...harvesters.map((harvester) => ({ enemy: "harvester" as const, id: harvester.id, ...at(harvester), radius: HARVESTER.radius })),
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

/** What a straight shot hits on its way from `from` to `to`. */
function hitsOf(from: Shot, to: Shot, targets: readonly Target[]): readonly Target[] {
  const touched = targets.filter((target) => distanceToPath(target, from, to) <= target.radius);
  if (from.gun.pierces) return touched;
  const first = nearest(from, touched);
  return first ? [first] : [];
}

/** Where a shot that killed flies on to. */
interface Onward {
  readonly shot: Shot;
  readonly to: Point;
}

/** `shot` sent on from a kill to the nearest enemy within `reach` meters that it has not struck, if there is one. */
function sendOn(farm: Farm, shot: Shot, kill: Target, reach: number, seen: ReadonlyMap<number, Seen>): Onward | null {
  const next = nearest(kill, targetsOf(farm, shot, seen).filter((each) => distance(kill, each) <= reach));
  if (!next) return null;
  const from = { x: kill.x, z: kill.z };
  const angle = Math.atan2(next.z - from.z, next.x - from.x);
  // A little past the target, so it is not stopped short by rounding.
  const seconds = (distance(from, next) + next.radius) / shot.speed;
  return { shot: { ...shot, ...from, from, origin: shot.origin ?? shot.from, angle, seconds }, to: { x: next.x, z: next.z } };
}

/** A level 3 bolt that killed flies on once from the kill, as strong as before. */
const bounce = (farm: Farm, shot: Shot, kill: Target, seen: ReadonlyMap<number, Seen>): Onward | null =>
  sendOn(farm, { ...shot, gun: { ...shot.gun, ricochet: 0 } }, kill, shot.gun.ricochet ?? 0, seen);

/** Follow through: what is left of a shot after its first kill, one plain hit that bursts, clings and throws nobody. */
function followOn(farm: Farm, shot: Shot, kill: Target, seen: ReadonlyMap<number, Seen>): Onward | null {
  const { gun } = shot;
  // A swing sends nothing flying that could go on.
  if (!gun.follows || gun.swing) return null;
  const { reach, share } = SKILLS.knacks.followThrough;
  const left: Gun = { ...gun, damage: gun.damage * share, splash: 0, pulp: 0, staggersWithin: 0, blastWithin: 0, sticks: false, follows: false };
  // A burst stands still where it is, so what flies on from it goes as fast as a seed.
  return sendOn(farm, { ...shot, gun: left, stuckTo: undefined, speed: gun.splash > 0 ? SHOOTER.speed : shot.speed }, kill, reach, seen);
}

/** A level 3 mortar's tomato leaves pulp where it bursts. */
function splatter(farm: Farm, { gun }: Shot, at: Point): Farm {
  if (!gun.pulp) return farm;
  const patch = { id: farm.nextId, kind: "pulp" as const, radius: gun.splash, seconds: gun.pulp, dries: farm.secondsLeft - gun.pulp, x: at.x, z: at.z };
  return { ...farm, patches: [...farm.patches, patch], nextId: farm.nextId + 1 };
}

/** What stays the same for every shot of one tick. */
interface Tick {
  readonly players: readonly Player[];
  readonly seconds: number;
  /** Where the shooter of a shot sees each enemy. */
  readonly sight: (slot: Shot["slot"]) => ReadonlyMap<number, Seen>;
}

/** What the shots flown so far in this tick have left: the farm, what to say, and the shots still under way. */
interface Flown {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
  readonly shots: readonly Shot[];
  /** Whom a blunderbuss threw in this tick, and whose it was. */
  readonly blasted: readonly Blasted[];
  /** The shot now flying has been sent on by Follow through, which happens once. */
  readonly followed?: boolean;
}

interface Blasted {
  readonly slot: Shot["slot"];
  readonly id: number;
}

/** Which way and how far a hit shoves, where the gun alone does not say. `blasts`: this hit is a pull's one throw of this enemy. */
interface Shove {
  readonly angle: number;
  readonly knock?: number;
  readonly blasts?: boolean;
}

/**
 * A burst throws away from its middle, hardest there and easing to its edge. A blunderbuss throws what it finds close
 * to the muzzle straight away from it, once a pull: the pull's other seeds add nothing. Anything else shoves along its flight.
 */
function shoveOf(flown: Flown, shot: Shot, { id, x, z }: Target): Shove {
  const { gun, slot, from } = shot;
  // The clinging shell sits on its host, so the push comes from the shooter instead.
  const centre = id === shot.stuckTo ? from : shot;
  const outward = (middle: Point) => Math.atan2(z - middle.z, x - middle.x);
  // A swing sweeps, so each thing it meets goes straight away from whoever swung.
  if (gun.swing) return { angle: outward(from) };
  // A turret's shell says how far it shoves, the same all over its burst.
  if (gun.splash > 0 && gun.push !== undefined) return { angle: outward(centre) };
  if (gun.splash > 0) {
    // Its own host gets the edge's shove: thrown the middle's 2 m, the next shell in the air would miss it.
    const share = id === shot.stuckTo ? 1 : Math.min(1, distance(shot, { x, z }) / gun.splash);
    return { angle: outward(centre), knock: KNOCKBACK.burst + (KNOCKBACK.edge - KNOCKBACK.burst) * share };
  }
  const isThrown = shot.blasted?.includes(id) === true || flown.blasted.some((each) => each.slot === slot && each.id === id);
  if (isThrown) return { angle: shot.angle, knock: 0 };
  if (gun.blastWithin === undefined || distance(from, { x, z }) > gun.blastWithin) return { angle: shot.angle };
  return { angle: outward(from), knock: BLUNDERBUSS.blast, blasts: true };
}

/** One shot landing on one enemy. `struckNow` is everything this shot has gone through by now, so a bounce skips them. */
function strike(tick: Tick, flown: Flown, shot: Shot, target: Target, struckNow: readonly number[]): Flown {
  const { gun, slot } = shot;
  const { enemy, id, x, z } = target;
  const { angle, knock, blasts } = shoveOf(flown, shot, target);
  const struck = strikeEnemy(flown.farm, tick.players, id, { gun, angle, slot, from: shot.from, away: distance(shot.origin ?? shot.from, target), ...(knock !== undefined && { knock }), ...(id === shot.stuckTo && { inside: true }) });
  const { farm, damage, poise, weak, armored, through, crossed } = struck;
  const survived = [...farm.slugs, ...farm.crows, ...farm.beetles, ...farm.spitters, ...farm.moles, ...farm.harvesters].some((each) => each.id === id);
  const said: GameEvent = { type: survived ? "hit" : "killed", enemy, id, slot, damage, poise, weak, armored, ...(through && { through }), ...(survived && crossed && { crossed }), angle, x, z };
  const spent = { ...shot, struck: struckNow };
  const bounced = survived ? null : bounce(farm, spent, target, tick.sight(slot));
  const followed = survived || bounced || flown.followed ? null : followOn(farm, spent, target, tick.sight(slot));
  const next = bounced ?? followed;
  const flying: readonly GameEvent[] = next ? [{ type: "ricochet", from: next.shot.from, to: next.to, ...(!gun.pierces && { seed: true }), ...next.shot.from }] : [];
  const blasted = blasts ? [...flown.blasted, { slot, id }] : flown.blasted;
  return { farm, events: [...flown.events, said, ...struck.events, ...flying], shots: next ? [...flown.shots, next.shot] : flown.shots, blasted, followed: flown.followed === true || followed !== null };
}

/** The seeds of a pull still in the air are told whom it threw, so they throw nobody twice in a later tick. */
function remembering(shots: readonly Shot[], blasted: readonly Blasted[]): readonly Shot[] {
  if (blasted.length === 0) return shots;
  return shots.map((shot) => {
    const thrown = shot.gun.blastWithin === undefined ? [] : blasted.filter(({ slot }) => slot === shot.slot).map(({ id }) => id);
    return thrown.length === 0 ? shot : { ...shot, blasted: [...(shot.blasted ?? []), ...thrown] };
  });
}

function strikeAll(tick: Tick, flown: Flown, shot: Shot, hits: readonly Target[]): Flown {
  const struckNow = [...shot.struck, ...hits.map(({ id }) => id)];
  return hits.reduce((now, target) => strike(tick, now, shot, target, struckNow), flown);
}

/** A shell bursts where it is: on everything within its splash, and on the enemy it clings to wherever that has got to. */
function burst(tick: Tick, flown: Flown, shot: Shot, targets: readonly Target[]): Flown {
  const { gun, slot, x, z } = shot;
  const wet: Flown = { ...flown, farm: splatter(flown.farm, shot, shot), events: [...flown.events, { type: "burst", slot, x, z, radius: gun.splash }] };
  return strikeAll(tick, wet, shot, targets.filter((target) => target.id === shot.stuckTo || distance(target, shot) <= gun.splash));
}

/** A lobbed shell comes down. A sticky one clings to the nearest enemy within reach and waits; any other bursts. */
function land(tick: Tick, flown: Flown, shot: Shot, targets: readonly Target[]): Flown {
  const { reach, seconds } = BLUEPRINT_EFFECTS.sticky;
  const host = shot.gun.sticks ? nearest(shot, targets.filter((target) => !target.under && distance(target, shot) <= reach)) : undefined;
  if (!host) return burst(tick, flown, shot, targets);
  const { enemy, id, x, z } = host;
  const clinging: Shot = { ...shot, x, z, speed: 0, seconds, stuckTo: id };
  // The shell does the work; the enemy carries it so clients can show it.
  const farm = withEnemy(flown.farm, id, (each) => ({ ...each, sticky: woundFor(flown.farm, shot.slot, seconds) }));
  return { ...flown, farm, shots: [...flown.shots, clinging], events: [...flown.events, { type: "stuck", slot: shot.slot, enemy, id, seconds, x, z }] };
}

/** A shell that clings goes where its enemy goes, and bursts when its time is up, or where it was if the enemy is gone. */
function ride(tick: Tick, flown: Flown, shot: Shot): Flown {
  const targets = targetsOf(flown.farm, shot, tick.sight(shot.slot));
  const host = targets.find(({ id }) => id === shot.stuckTo);
  const riding: Shot = { ...shot, ...(host && { x: host.x, z: host.z }), seconds: shot.seconds - tick.seconds };
  return riding.seconds > LANDED ? { ...flown, shots: [...flown.shots, riding] } : burst(tick, flown, riding, targets);
}

/** Everyone a swing meets: within its reach and its arc, and of the crows only one in its dive. */
function inSwing({ crows }: Farm, { angle, from }: Shot, { reach, arc }: NonNullable<Gun["swing"]>, targets: readonly Target[]): readonly Target[] {
  const isAloft = (id: number) => crows.some((crow) => crow.id === id && crow.act !== "dive");
  return targets.filter(({ id, x, z }) => distance(from, { x, z }) <= reach && Math.cos(Math.atan2(z - from.z, x - from.x) - angle) >= Math.cos(arc / 2) && !isAloft(id));
}

/** Moves one shot along, and does what it does to whatever it meets. A swing goes nowhere: it is over at once. */
function fly(tick: Tick, flown: Flown, shot: Shot): Flown {
  if (shot.stuckTo !== undefined) return ride(tick, flown, shot);
  const { swing } = shot.gun;
  if (swing) return strikeAll(tick, flown, shot, inSwing(flown.farm, shot, swing, targetsOf(flown.farm, shot, tick.sight(shot.slot))));
  const { slot, gun, angle, speed } = shot;
  const time = Math.min(shot.seconds, tick.seconds);
  const wanted = { x: shot.x + Math.cos(angle) * speed * time, z: shot.z + Math.sin(angle) * speed * time };
  // Lobbed shots fly over everything.
  const blocked = gun.splash > 0 ? null : blockedAlong(shot, wanted);
  const share = blocked ?? 1;
  const moved: Shot = { ...shot, x: shot.x + (wanted.x - shot.x) * share, z: shot.z + (wanted.z - shot.z) * share, seconds: blocked === null ? shot.seconds - time : 0 };
  const targets = targetsOf(flown.farm, shot, tick.sight(slot));
  const hasLanded = moved.seconds <= LANDED;
  if (gun.splash > 0) return hasLanded ? land(tick, flown, moved, targets) : { ...flown, shots: [...flown.shots, moved] };
  const hits = hitsOf(shot, moved, targets);
  const stopped: readonly GameEvent[] = blocked !== null && hits.length === 0 ? [{ type: "blocked", slot, x: moved.x, z: moved.z }] : [];
  const struck = strikeAll(tick, { ...flown, events: [...flown.events, ...stopped] }, moved, hits);
  if (hasLanded || (hits.length > 0 && !gun.pierces)) return struck;
  const onward = { ...moved, struck: [...shot.struck, ...hits.map(({ id }) => id)], ...(struck.followed && { gun: { ...gun, follows: false } }) };
  return { ...struck, shots: [...struck.shots, onward] };
}

/** Moves every shot along, whoever or whatever fired it. */
export function flyShots(world: World, seconds: number): World {
  if (world.shots.length === 0) return world;
  const seenBy = new Map<Shot["slot"], ReadonlyMap<number, Seen>>();
  const sight = (slot: Shot["slot"]) => seenBy.get(slot) ?? seenBy.set(slot, enemiesSeenBy(world, slot)).get(slot) ?? new Map<number, Seen>();
  const tick: Tick = { players: world.players, seconds, sight };
  const { farm, events, shots, blasted } = world.shots.reduce<Flown>((flown, shot) => fly(tick, { ...flown, followed: false }, shot), { farm: world.farm, events: world.events, shots: [], blasted: [] });
  return { ...world, farm, shots: remembering(shots, blasted), events };
}
