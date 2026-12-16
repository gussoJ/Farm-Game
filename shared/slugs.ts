import { tileCenter } from "./field";
import { nextRandom } from "./random";
import { distance, EMPTY_TILE, type Farm, type GameEvent, nearest, type Player, type Point, type Slug } from "./state";
import { FARM_HALF_SIZE, NIGHT_SECONDS, NIGHT_SPAWN_SECONDS, SLUG } from "./tuning";

/** A random spot on the farm's edge. */
function edgeSpot(random: number): readonly [spot: Point, random: number] {
  const [side, afterSide] = nextRandom(random);
  const [along, next] = nextRandom(afterSide);
  const offset = (along * 2 - 1) * FARM_HALF_SIZE;
  const edge = side % 0.5 < 0.25 ? -FARM_HALF_SIZE : FARM_HALF_SIZE;
  return [side < 0.5 ? { x: edge, z: offset } : { x: offset, z: edge }, next];
}

function spawn(farm: Farm, seconds: number): Farm {
  if (farm.slugsToCome === 0) return farm;
  const nextSlugIn = farm.nextSlugIn - seconds;
  if (nextSlugIn > 0) return { ...farm, nextSlugIn };
  const [spot, random] = edgeSpot(farm.random);
  const slugsToCome = farm.slugsToCome - 1;
  // Spreads the rest evenly over what is left of the spawning time.
  const spawnTime = Math.max(0, farm.secondsLeft - (NIGHT_SECONDS - NIGHT_SPAWN_SECONDS));
  return {
    ...farm,
    random,
    slugs: [...farm.slugs, { ...spot, id: farm.nextId, hp: SLUG.hp, eating: 0, full: false }],
    nextId: farm.nextId + 1,
    slugsToCome,
    nextSlugIn: slugsToCome === 0 ? 0 : spawnTime / slugsToCome,
  };
}

function crawl(slug: Slug, target: Point, seconds: number): Slug {
  const gap = distance(slug, target);
  const step = Math.min(gap, SLUG.speed * seconds);
  if (gap === 0) return slug;
  return {
    ...slug,
    x: slug.x + ((target.x - slug.x) / gap) * step,
    z: slug.z + ((target.z - slug.z) / gap) * step,
    eating: 0,
  };
}

interface Moved {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
}

/** The closest point on the farm's edge. */
function nearestExit({ x, z }: Point): Point {
  const toSide = FARM_HALF_SIZE - Math.abs(x);
  const toEnd = FARM_HALF_SIZE - Math.abs(z);
  return toSide < toEnd ? { x: (Math.sign(x) || 1) * FARM_HALF_SIZE, z } : { x, z: (Math.sign(z) || 1) * FARM_HALF_SIZE };
}

/**
 * Heads for the nearest crop, eats that one, and leaves. So a night never costs more crops than it had slugs.
 * With nothing left to eat, goes for the nearest player.
 */
function stepSlug({ farm, events }: Moved, slug: Slug, standing: readonly Player[], seconds: number): Moved {
  const withSlug = (next: Slug): Farm => ({
    ...farm,
    slugs: farm.slugs.map((each) => (each.id === next.id ? next : each)),
  });
  if (slug.full) {
    const exit = nearestExit(slug);
    const gone = distance(slug, exit) === 0;
    const left = { ...farm, slugs: farm.slugs.filter((each) => each.id !== slug.id) };
    return { farm: gone ? left : withSlug(crawl(slug, exit, seconds)), events };
  }
  const crops = farm.tiles.flatMap((tile, index) => (tile.crop ? [{ ...tileCenter(index), index }] : []));
  const crop = nearest(slug, crops);
  if (!crop) {
    const prey = nearest(slug, standing);
    return prey ? { farm: withSlug(crawl(slug, prey, seconds)), events } : { farm, events };
  }
  if (distance(slug, crop) > 0.01) return { farm: withSlug(crawl(slug, crop, seconds)), events };

  const eating = slug.eating + seconds;
  if (eating < SLUG.eatSeconds) return { farm: withSlug({ ...slug, eating }), events };
  const fed = withSlug({ ...slug, eating: 0, full: true });
  return {
    farm: {
      ...fed,
      tiles: fed.tiles.map((tile, index) => (index === crop.index ? EMPTY_TILE : tile)),
      report: { ...fed.report, eaten: fed.report.eaten + 1 },
    },
    events: [...events, { type: "eaten", tile: crop.index }],
  };
}

export function stepSlugs(farm: Farm, players: readonly Player[], seconds: number): Moved {
  const spawned = spawn(farm, seconds);
  const standing = players.filter((player) => player.hp > 0);
  return spawned.slugs.reduce<Moved>((moved, slug) => stepSlug(moved, slug, standing, seconds), {
    farm: spawned,
    events: [],
  });
}
