// Defensive plants at work: marigolds keep slugs off their neighbors, thornbushes prick, puffballs burst.
import { plantedTiles } from "./enemies";
import { strikeEnemy } from "./hits";
import { cleared, isGuardGrown, neighborsOf } from "./soil";
import { distance, type Farm, type GameEvent, type Gun, type Player, type Point, type Thorn, type World } from "./state";
import { BUILD_REACH, DEFENSES, PUFFBALL, THORN } from "./tuning";
import { isBuildableGround, squareCenter, tileCenter } from "./world";

/** The crops slugs will go for: not those right next to a grown marigold, unless there are no others. */
export function edibleTiles(farm: Pick<Farm, "tiles">): ReturnType<typeof plantedTiles> {
  const planted = plantedTiles(farm);
  const shunned = new Set(
    farm.tiles.flatMap((tile, index) => (tile.guard?.kind === "marigold" && isGuardGrown(tile) ? neighborsOf(index) : [])),
  );
  const welcome = planted.filter(({ tile }) => !shunned.has(tile));
  return welcome.length > 0 ? welcome : planted;
}

const PRICK: Gun = { damage: THORN.damage, cooldown: 0, pierces: false, splash: 0, slowSeconds: THORN.slowSeconds };
const PUFF: Gun = { damage: PUFFBALL.damage, cooldown: 0, pierces: false, splash: PUFFBALL.radius, slowSeconds: PUFFBALL.slowSeconds };

/** A thornbush, on a tile or on open ground, wherever it stands. */
interface Bush extends Point {
  readonly tile: number | null;
  readonly thorn: number | null;
  readonly uses: number;
}

function bushesOf(farm: Farm): readonly Bush[] {
  const onTiles = farm.tiles.flatMap((tile, index) =>
    tile.guard?.kind === "thornbush" && isGuardGrown(tile) ? [{ ...tileCenter(index), tile: index, thorn: null, uses: tile.guard.uses }] : [],
  );
  const onGround = farm.thorns.flatMap((each) =>
    each.grown >= DEFENSES.thornbush.days ? [{ ...squareCenter(each.square), tile: null, thorn: each.id, uses: each.uses }] : [],
  );
  return [...onTiles, ...onGround];
}

/** One prick or burst used up. A plant with none left is gone. */
function useUp(farm: Farm, tile: number | null, thorn: number | null): Farm {
  if (thorn !== null) {
    const thorns = farm.thorns.flatMap((each) => (each.id !== thorn ? [each] : each.uses > 1 ? [{ ...each, uses: each.uses - 1 }] : []));
    return { ...farm, thorns };
  }
  const tiles = farm.tiles.map((each, index) => {
    if (index !== tile || !each.guard) return each;
    return each.guard.uses > 1 ? { ...each, guard: { ...each.guard, uses: each.guard.uses - 1 } } : cleared(each);
  });
  return { ...farm, tiles };
}

interface Step {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
}

/** Hits one enemy, with the hit or killed event shots make. */
function strike(step: Step, players: readonly Player[], id: number, gun: Gun, from: Point): Step {
  const enemy = [...step.farm.slugs, ...step.farm.crows].find((each) => each.id === id);
  if (!enemy) return step;
  const angle = Math.atan2(enemy.z - from.z, enemy.x - from.x);
  const struck = strikeEnemy(step.farm, players, id, { gun, angle, slot: null });
  const survived = [...struck.farm.slugs, ...struck.farm.crows].some((each) => each.id === id);
  const kind = step.farm.slugs.some((each) => each.id === id) ? "slug" : "crow";
  const hit: GameEvent = { type: survived ? "hit" : "killed", enemy: kind, id, slot: null, damage: struck.damage, angle, x: enemy.x, z: enemy.z };
  return { farm: struck.farm, events: [...step.events, hit, ...struck.events] };
}

/** Slugs crawling through a thornbush are pricked and slowed. One that is slowed already slips through. */
function prick(step: Step, players: readonly Player[]): Step {
  return bushesOf(step.farm).reduce((now, bush) => {
    const victim = now.farm.slugs.find((slug) => slug.slowed === 0 && distance(slug, bush) <= THORN.reach);
    if (!victim) return now;
    const struck = strike(now, players, victim.id, PRICK, victim);
    const pricked: GameEvent = { type: "pricked", id: victim.id, x: victim.x, z: victim.z };
    return { farm: useUp(struck.farm, bush.tile, bush.thorn), events: [...struck.events, pricked] };
  }, step);
}

/** True if a shot passed through this spot during the last tick, or a mortar burst reached it. */
function isShot(world: World, spot: Point, seconds: number): boolean {
  const byShot = world.shots.some((shot) => {
    if (shot.gun.splash > 0) return false;
    const back = { x: shot.x - Math.cos(shot.angle) * shot.speed * seconds, z: shot.z - Math.sin(shot.angle) * shot.speed * seconds };
    return distanceToSegment(spot, back, shot) <= PUFFBALL.shotReach;
  });
  return byShot || world.events.some((event) => event.type === "burst" && distance(event, spot) <= event.radius);
}

function distanceToSegment(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = dx * dx + dz * dz;
  const share = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.z - from.z) * dz) / length));
  return distance(point, { x: from.x + dx * share, z: from.z + dz * share });
}

function isNear(farm: Farm, spot: Point): boolean {
  const slugs = farm.slugs.some((slug) => distance(slug, spot) <= PUFFBALL.trigger);
  return slugs || farm.crows.some((crow) => crow.height <= PUFFBALL.lowCrow && distance(crow, spot) <= PUFFBALL.trigger);
}

/** Puffballs burst when an enemy comes near or a shot hits them: damage and slowing all around. */
function puff(step: Step, world: World, seconds: number): Step {
  return step.farm.tiles.reduce((now, tile, index) => {
    const spot = tileCenter(index);
    if (tile.guard?.kind !== "puffball" || !isGuardGrown(tile) || !(isNear(now.farm, spot) || isShot(world, spot, seconds))) return now;
    const caught = [...now.farm.slugs, ...now.farm.crows.filter((crow) => crow.height <= PUFFBALL.lowCrow)].filter(
      (enemy) => distance(enemy, spot) <= PUFFBALL.radius,
    );
    const struck = caught.reduce((each, enemy) => strike(each, world.players, enemy.id, PUFF, spot), now);
    const puffed: GameEvent = { type: "puffed", tile: index, ...spot };
    return { farm: useUp(struck.farm, index, null), events: [...struck.events, puffed] };
  }, step);
}

/** Each tick: thornbushes prick and puffballs burst. Call after shots have flown. */
export function stepPlants(world: World, seconds: number): World {
  const { farm } = world;
  const isQuiet = farm.slugs.length === 0 && farm.crows.length === 0 && world.shots.length === 0 && !world.events.some((event) => event.type === "burst");
  if (isQuiet) return world;
  const step = puff(prick({ farm, events: [] }, world.players), world, seconds);
  return step.events.length === 0 ? world : { ...world, farm: step.farm, events: [...world.events, ...step.events] };
}

/** A thornbush on open ground, where nothing is built or growing. */
export function sowThorn(world: World, player: Player, square: number): World {
  const { farm } = world;
  const taken = farm.structures.some((each) => each.square === square) || farm.thorns.some((each) => each.square === square);
  const isFar = distance(player, squareCenter(square)) > BUILD_REACH;
  if (farm.seeds.thornbush === 0 || taken || isFar || !isBuildableGround(square, false, 0)) return world;
  const thorn: Thorn = { id: farm.nextId, square, grown: 0, uses: DEFENSES.thornbush.uses };
  return {
    ...world,
    farm: { ...farm, thorns: [...farm.thorns, thorn], nextId: farm.nextId + 1, seeds: { ...farm.seeds, thornbush: farm.seeds.thornbush - 1 } },
    events: [...world.events, { type: "sown", slot: player.slot, square }],
  };
}

/** Thornbushes on open ground grow a day each night, without water. */
export function growThorns(thorns: readonly Thorn[]): readonly Thorn[] {
  return thorns.map((each) => (each.grown < DEFENSES.thornbush.days ? { ...each, grown: each.grown + 1 } : each));
}
