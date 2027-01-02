// The bloated slug: a slug that bursts by a wall or a player instead of eating (docs/PHASE8.md, section 4).
// Shot or kicked to death, swelling or not, it bursts as well, and then hurts only pests: that is `pop` in hits.ts.
import { angleTo, type Moved, type StepPests } from "./enemies";
import { pop } from "./hits";
import { routeTo } from "./route";
import { become, crawlTo, isOver, later, withoutSlug, withSlug } from "./slugs";
import { distance, type Farm, type GameEvent, type Player, type Point, type Slug, type Structure } from "./state";
import { choose, playerOptions } from "./targets";
import { BLOATED, SLUG, TARGETS, TILE_SIZE } from "./tuning";
import { squareCenter } from "./world";

/** This slug, swollen. */
export const swollen = (slug: Slug): Slug => ({ ...slug, hp: BLOATED.hp, maxHp: BLOATED.hp, bloated: true });

/** Whether a wall's side is within `meters` of `at`. */
const isBeside = (wall: Structure, at: Point, meters: number): boolean => wall.kind === "wall" && distance(squareCenter(wall.square), at) <= meters + TILE_SIZE / 2;

/** The nearest wall or standing player: both weigh the same in its row, so only meters count. */
function goalOf(farm: Farm, slug: Slug, standing: readonly Player[]): Point | undefined {
  const walls = farm.structures.filter(({ kind }) => kind === "wall").map(({ square }) => squareCenter(square));
  const options = [...playerOptions(farm, TARGETS.bloated, slug, standing), ...walls.map((at) => ({ at, weight: TARGETS.bloated.wall, what: at }))];
  return choose<Point>(slug, options, []);
}

function crawl(moved: Moved, slug: Slug, standing: readonly Player[], seconds: number): Moved {
  const { farm, events } = moved;
  const goal = goalOf(farm, slug, standing);
  if (!goal) return withSlug(moved, slug);
  const isNear = standing.some((each) => distance(each, slug) <= BLOATED.reach) || farm.structures.some((each) => isBeside(each, slug, BLOATED.reach));
  if (!isNear) return crawlTo(moved, slug, routeTo(slug, goal, farm.land).next, seconds);
  const { id, x, z } = slug;
  // Its swell is a slug's windup under the same name, so a hit, a save and an older client know it.
  return withSlug({ ...moved, events: [...events, { type: "bloating", id, seconds: BLOATED.swellSeconds, x, z }] }, become(slug, "windup", { angle: angleTo(slug, goal) }));
}

/** Nobody stopped it: players, walls and pests in its ring are hurt. Turrets are not. */
function burst(moved: Moved, slug: Slug): Moved {
  const { farm, events, hazards } = withoutSlug(moved, slug);
  const hit = farm.structures.filter((each) => isBeside(each, slug, BLOATED.radius));
  const structures = farm.structures.flatMap((each) => (!hit.includes(each) ? [each] : each.hp > BLOATED.wallDamage ? [{ ...each, hp: each.hp - BLOATED.wallDamage }] : []));
  const broken = hit.filter(({ hp }) => hp <= BLOATED.wallDamage).map(({ square }): GameEvent => ({ type: "broken", square }));
  const popped = pop({ ...farm, structures }, slug, slug, null, true);
  const ring = { x: slug.x, z: slug.z, radius: BLOATED.radius, damage: BLOATED.playerDamage, by: slug.id, angle: slug.angle, outward: true };
  return { farm: popped.farm, events: [...events, ...popped.events, ...broken], hazards: [...hazards, ring] };
}

function act(moved: Moved, slug: Slug, standing: readonly Player[], seconds: number): Moved {
  if (slug.act === "windup") return isOver(slug, BLOATED.swellSeconds) ? burst(moved, slug) : withSlug(moved, slug);
  if (slug.act === "hurt") return withSlug(moved, isOver(slug, SLUG.hurtSeconds) ? become(slug, "crawl") : slug);
  return crawl(moved, slug, standing, seconds);
}

export const stepBloated: StepPests = (moved, players, seconds) => {
  const standing = players.filter((player) => player.hp > 0);
  return moved.farm.slugs.filter(({ bloated }) => bloated).reduce<Moved>((now, { id }) => {
    // As it is now: one that burst just before it may have hurt, thrown or popped it.
    const before = now.farm.slugs.find((each) => each.id === id);
    const slug = before && later(before, seconds);
    return slug ? act(now, slug, standing, seconds) : now;
  }, moved);
};
