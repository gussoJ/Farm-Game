import { besideOnEdge, countDown, edgeSpot, loseCrop, type Moved, moveToward, nearestExit, nextArrival, plantedTiles } from "./enemies";
import { slugHp, slugSpeed, slugWave } from "./phases";
import { nearestByRoute, routeTo } from "./route";
import { distance, type Farm, type Player, type Point, type Slug } from "./state";
import { aroundTurret, wallInTheWay } from "./structures";
import { SLOWED_SPEED, SLUG, WALL } from "./tuning";

function spawn(farm: Farm, seconds: number): Farm {
  if (farm.slugsToCome === 0) return farm;
  const nextSlugIn = countDown(farm, farm.nextSlugIn, seconds);
  if (nextSlugIn > 0) return { ...farm, nextSlugIn };
  const waveSize = slugWave(farm);
  // Every second slug of a wave comes beside the one before it, so waves are pairs from several sides.
  const leader = (farm.slugsToCome % waveSize) % 2 === 1 ? farm.slugs.at(-1) : undefined;
  const [spot, random] = leader ? besideOnEdge(leader, farm.random) : edgeSpot(farm.random);
  const slugsToCome = farm.slugsToCome - 1;
  return {
    ...farm,
    random,
    slugs: [...farm.slugs, { ...spot, id: farm.nextId, hp: slugHp(farm), eating: 0, full: false, slowed: 0 }],
    nextId: farm.nextId + 1,
    slugsToCome,
    nextSlugIn: nextArrival(farm.secondsLeft, slugsToCome, waveSize),
  };
}

function withSlug({ farm, events }: Moved, next: Slug): Moved {
  return { farm: { ...farm, slugs: farm.slugs.map((each) => (each.id === next.id ? next : each)) }, events };
}

/** One step toward a spot, or one bite out of the wall in the way. */
function crawl(moved: Moved, slug: Slug, next: Point, seconds: number): Moved {
  const { farm, events } = moved;
  const speed = slugSpeed(farm) * (slug.slowed > 0 ? SLOWED_SPEED : 1);
  const spot = aroundTurret(farm, slug, moveToward(slug, next, speed * seconds), next);
  const wall = wallInTheWay(farm, slug, spot);
  if (!wall) return withSlug(moved, { ...slug, ...spot, eating: 0 });
  const chewed = { ...wall, hp: wall.hp - WALL.chewDamage * seconds };
  const structures = farm.structures.flatMap((each) => (each !== wall ? [each] : chewed.hp > 0 ? [chewed] : []));
  const broke = chewed.hp > 0 ? [] : [{ type: "broken", square: wall.square } as const];
  return withSlug({ farm: { ...farm, structures }, events: [...events, ...broke] }, { ...slug, eating: slug.eating + seconds });
}

/**
 * Heads for the nearest crop, eats that one, and leaves. So a night never costs more crops than it had enemies.
 * With nothing left to eat, goes for the nearest player.
 */
function stepSlug(moved: Moved, before: Slug, standing: readonly Player[], seconds: number): Moved {
  const slug = before.slowed > 0 ? { ...before, slowed: Math.max(0, before.slowed - seconds) } : before;
  if (slug.full) {
    const exit = nearestExit(slug);
    if (distance(slug, exit) > 0) return crawl(moved, slug, routeTo(slug, exit).next, seconds);
    return { ...moved, farm: { ...moved.farm, slugs: moved.farm.slugs.filter(({ id }) => id !== slug.id) } };
  }
  const meal = nearestByRoute(slug, plantedTiles(moved.farm));
  if (!meal) {
    const prey = nearestByRoute(slug, standing);
    return prey ? crawl(moved, slug, prey.route.next, seconds) : withSlug(moved, slug);
  }
  if (meal.route.length > 0.01) return crawl(moved, slug, meal.route.next, seconds);
  const eating = slug.eating + seconds;
  if (eating < SLUG.eatSeconds) return withSlug(moved, { ...slug, eating });
  return loseCrop(withSlug(moved, { ...slug, eating: 0, full: true }), meal.goal.tile);
}

export function stepSlugs(farm: Farm, players: readonly Player[], seconds: number): Moved {
  const spawned = spawn(farm, seconds);
  const standing = players.filter((player) => player.hp > 0);
  return spawned.slugs.reduce<Moved>((moved, slug) => stepSlug(moved, slug, standing, seconds), { farm: spawned, events: [] });
}
