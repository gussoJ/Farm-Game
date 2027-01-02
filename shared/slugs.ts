import { along, angleTo, twistOf, loseCrop, type Moved, moveToward, pushed, wayOut } from "./enemies";
import { tileAt } from "./field";
import { edibleTiles } from "./soil";
import { slugSpeed } from "./phases";
import { nearestByRoute, routeTo } from "./route";
import { distance, type Farm, nearest, type Player, type Point, type Slug, type SlugAct } from "./state";
import { choose, playerOptions } from "./targets";
import { aroundTurret, wallInTheWay } from "./structures";
import { KITCHEN, LEAP, SLOWED_SPEED, SLUG, SWARM, TARGETS } from "./tuning";
import { squareCenter } from "./world";

/** Who a slug can see this tick, and where every other enemy on the ground is, to share targets with. */
interface Scene {
  readonly standing: readonly Player[];
  readonly rivals: readonly (Point & { readonly id: number })[];
}

type ActStep = (moved: Moved, slug: Slug, scene: Scene, seconds: number) => Moved;

/** Starts a new act. */
export function become(slug: Slug, act: SlugAct, changes: Partial<Slug> = {}): Slug {
  return { ...slug, ...changes, act, since: 0 };
}

export function withSlug(moved: Moved, next: Slug): Moved {
  return { ...moved, farm: { ...moved.farm, slugs: moved.farm.slugs.map((each) => (each.id === next.id ? next : each)) } };
}

export function withoutSlug(moved: Moved, { id }: Slug): Moved {
  return { ...moved, farm: { ...moved.farm, slugs: moved.farm.slugs.filter((each) => each.id !== id) } };
}

/** Meters per second right now. It pushes forward and rests, so its speed swings from nothing to twice its average. */
function crawlSpeed(farm: Farm, slug: Slug): number {
  const pulse = 1 + Math.sin((2 * Math.PI * slug.since) / SLUG.pulseSeconds);
  const temper = slug.temper === "bold" ? SLUG.boldSpeed : 1;
  const kind = twistOf(farm) === "swarm" ? SWARM.speed : 1;
  return slugSpeed(farm) * pulse * temper * kind * (slug.slowed > 0 ? SLOWED_SPEED : 1);
}

/** The player this slug is after, if any, weighed by its temper's row against its nearest crop. Siege slugs ignore players. */
export function preyOf(farm: Farm, slug: Slug, { standing, rivals }: Scene): Player | undefined {
  if (slug.full || twistOf(farm) === "siege") return undefined;
  const row = TARGETS[slug.temper];
  const seen = standing.filter((each) => distance(each, slug) <= SLUG.boldSight);
  const crop = nearest(slug, edibleTiles(farm));
  const options = [...playerOptions(farm, row, slug, seen), ...(crop ? [{ at: crop, weight: row.crop, what: undefined }] : [])];
  return choose(slug, options, rivals.filter(({ id }) => id !== slug.id));
}

/** A player close in front of a slug that is not shy, on its way to `next`. Even a greedy slug will not crawl around them. */
function inTheWay(farm: Farm, slug: Slug, standing: readonly Player[], next: Point): Player | undefined {
  // Siege slugs have their minds on what was built.
  if (slug.temper === "shy" || twistOf(farm) === "siege") return undefined;
  const heading = angleTo(slug, next);
  return standing.find((each) => {
    const off = angleTo(slug, each) - heading;
    return distance(each, slug) <= SLUG.guardReach && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= SLUG.guardAngle;
  });
}

/** On a siege, the wall nearest a slug, if anything was built. */
function siegeWall(farm: Farm, slug: Slug): Point | undefined {
  if (twistOf(farm) !== "siege") return undefined;
  return nearestByRoute(slug, farm.structures.filter(({ kind }) => kind === "wall").map(({ square }) => squareCenter(square)), farm.land)?.goal;
}

/** The crop it heads for: the nearest one it likes, or else the nearest of any. On a siege, the one nearest the kitchen. */
function mealOf(farm: Farm, slug: Slug) {
  const planted = edibleTiles(farm);
  if (twistOf(farm) === "siege") {
    const byKitchen = [...planted].sort((a, b) => distance(a, KITCHEN.board) - distance(b, KITCHEN.board))[0];
    return byKitchen ? nearestByRoute(slug, [byKitchen], farm.land) : null;
  }
  const liked = planted.filter(({ tile }) => farm.tiles[tile]?.crop === slug.likes);
  return nearestByRoute(slug, liked.length > 0 ? liked : planted, farm.land);
}

/** Ticks add up with rounding errors, so an act ends a hair early rather than a tick late. */
export const isOver = (slug: Slug, seconds: number) => slug.since >= seconds - 1e-9;

/** How a slug attacks: bold ones leap, further and quicker; the rest lunge. A second leap winds up quicker. */
export function strikeOf({ temper, again, lunges }: Pick<Slug, "temper" | "again" | "lunges">) {
  const isLeap = temper === "bold" && !lunges;
  return {
    meters: isLeap ? LEAP.meters : SLUG.lungeMeters,
    seconds: isLeap ? LEAP.seconds : SLUG.lungeSeconds,
    reach: isLeap ? LEAP.meters : SLUG.reach,
    windup: again ? LEAP.againWindup : SLUG.windupSeconds,
    aim: again ? LEAP.againAim : SLUG.aimSeconds,
  };
}

function windUp(moved: Moved, slug: Slug, angle: number, again = false): Moved {
  const next = become(slug, "windup", { angle, again });
  const { meters, windup } = strikeOf(next);
  return withSlug({ ...moved, events: [...moved.events, { type: "windup", id: slug.id, angle, meters, seconds: windup, x: slug.x, z: slug.z }] }, next);
}

/** One step toward `next`, swaying a little. A wall in the way is attacked instead. */
export function crawlTo(moved: Moved, slug: Slug, next: Point, seconds: number): Moved {
  const { farm } = moved;
  const meters = crawlSpeed(farm, slug) * seconds;
  const sway = distance(slug, next) > 1 ? SLUG.weave * Math.sin((2 * Math.PI * (slug.since + slug.id)) / SLUG.weaveSeconds) : 0;
  const ahead = sway === 0 ? moveToward(slug, next, meters) : along(slug, angleTo(slug, next) + sway, meters);
  const spot = aroundTurret(farm, slug, ahead, next);
  const wall = wallInTheWay(farm, slug, spot);
  if (wall) return windUp(moved, slug, angleTo(slug, spot));
  const { x, z } = pushed(farm, slug, spot);
  const angle = x === slug.x && z === slug.z ? slug.angle : angleTo(slug, { x, z });
  return withSlug(moved, { ...slug, x, z, angle });
}


/** Slugs winding up or lunging close enough to be at `player`. A lunge that went past still counts until it ends. */
function attackersOf({ slugs }: Farm, player: Point): number {
  return slugs.filter((slug) => !slug.bloated && (slug.act === "windup" || slug.act === "lunge") && distance(slug, player) <= strikeOf(slug).reach + strikeOf(slug).meters).length;
}

/** Lunges at `player`, unless enough slugs already are. Then it circles them, waiting its turn. */
function attack(moved: Moved, slug: Slug, player: Point, seconds: number): Moved {
  const most = twistOf(moved.farm) === "hunt" ? 1 : SLUG.attackersAtOnce;
  if (attackersOf(moved.farm, player) < most) return windUp(moved, slug, angleTo(slug, player));
  const around = along(player, angleTo(player, slug) + SLUG.circleStep, strikeOf(slug).reach);
  return crawlTo(moved, slug, around, seconds);
}

const crawl: ActStep = (moved, slug, scene, seconds) => {
  const { standing } = scene;
  if (slug.full) return withSlug(moved, become(slug, "leave"));
  const prey = preyOf(moved.farm, slug, scene);
  if (prey && distance(prey, slug) <= strikeOf(slug).reach) return attack(moved, slug, prey, seconds);
  if (prey) return crawlTo(moved, slug, routeTo(slug, prey, moved.farm.land).next, seconds);
  const wall = siegeWall(moved.farm, slug);
  if (wall) return crawlTo(moved, slug, routeTo(slug, wall, moved.farm.land).next, seconds);
  const meal = mealOf(moved.farm, slug);
  if (meal && meal.route.length <= 0.01) return withSlug(moved, become(slug, "eat"));
  const blocker = meal && inTheWay(moved.farm, slug, standing, meal.route.next);
  if (blocker) return attack(moved, slug, blocker, seconds);
  if (meal) return crawlTo(moved, slug, meal.route.next, seconds);
  // Nothing left to eat: it goes for whoever is closest, so it never just sits there.
  const anyone = nearestByRoute(slug, standing, moved.farm.land);
  return anyone ? crawlTo(moved, slug, anyone.route.next, seconds) : withSlug(moved, slug);
};

const isOnCrop = (farm: Farm, slug: Slug): boolean => edibleTiles(farm).some(({ tile }) => tile === tileAt(slug));

const eat: ActStep = (moved, slug, _scene, seconds) => {
  const meal = mealOf(moved.farm, slug);
  // A crop eaten from under it is no head start on the next one: only a shove off a crop still there keeps the meal.
  if (!meal || meal.route.length > 0.01) return withSlug(moved, become(slug, "crawl", isOnCrop(moved.farm, slug) ? {} : { meal: 0 }));
  const eaten = slug.meal + seconds;
  if (eaten < SLUG.eatSeconds) return withSlug(moved, { ...slug, meal: eaten });
  return loseCrop(withSlug(moved, become(slug, "leave", { meal: 0, full: true })), meal.goal.tile);
};

/** Rears up, turning to follow its prey until the aim is fixed. */
const windup: ActStep = (moved, slug, scene) => {
  const strike = strikeOf(slug);
  if (isOver(slug, strike.windup)) {
    const lunging = become(slug, "lunge");
    return withSlug({ ...moved, events: [...moved.events, { type: "lunged", id: slug.id, angle: slug.angle, meters: strike.meters, x: slug.x, z: slug.z }] }, lunging);
  }
  const prey = preyOf(moved.farm, slug, scene);
  const isAiming = slug.since < strike.aim && prey && distance(prey, slug) <= strike.reach * 1.5;
  return withSlug(moved, isAiming ? { ...slug, angle: angleTo(slug, landingOf(slug, prey)) } : slug);
};

/** Where a player walking on will be when a lunge started now would reach them. Walking straight on is not enough to dodge. */
function landingOf(slug: Slug, { x, z, velocity }: Player): Point {
  const strike = strikeOf(slug);
  const seconds = (strike.windup - slug.since + distance(slug, { x, z }) / (strike.meters / strike.seconds)) * SLUG.leadShare;
  return { x: x + velocity.x * seconds, z: z + velocity.z * seconds };
}

/** Shoots forward along its angle. Whatever stands where it passes is hurt; a wall it runs into takes a bite. */
const lunge: ActStep = (moved, slug, scene, seconds) => {
  const strike = strikeOf(slug);
  if (slug.since > strike.seconds + 1e-9) return lungeEnds(moved, slug, scene);
  const ahead = along(slug, slug.angle, (strike.meters / strike.seconds) * seconds);
  const wall = wallInTheWay(moved.farm, slug, ahead);
  if (wall) {
    const bitten = { ...wall, hp: wall.hp - SLUG.wallDamage };
    const structures = moved.farm.structures.flatMap((each) => (each !== wall ? [each] : bitten.hp > 0 ? [bitten] : []));
    const broke = bitten.hp > 0 ? [] : [{ type: "broken", square: wall.square } as const];
    return withSlug({ ...moved, farm: { ...moved.farm, structures }, events: [...moved.events, ...broke] }, become(slug, "recover"));
  }
  const { x, z } = pushed(moved.farm, slug, ahead);
  const hazard = { x, z, radius: SLUG.lungeRadius, damage: SLUG.lungeDamage, by: slug.id, angle: slug.angle };
  return withSlug({ ...moved, hazards: [...moved.hazards, hazard] }, { ...slug, x, z });
};

/** A bold slug that missed may leap once more from day LEAP.againFromDay; otherwise it lies flat. */
function lungeEnds(moved: Moved, slug: Slug, scene: Scene): Moved {
  const prey = slug.temper === "bold" && !slug.again && moved.farm.day >= LEAP.againFromDay ? preyOf(moved.farm, slug, scene) : undefined;
  const gap = prey ? distance(prey, slug) : 0;
  if (prey && gap > LEAP.missed && gap <= LEAP.meters) return windUp(moved, slug, angleTo(slug, prey), true);
  return withSlug(moved, become(slug, "recover", { again: false }));
}

/** Lies still for a while, then crawls on. */
const lying = (seconds: (slug: Slug) => number): ActStep => (moved, slug) =>
  withSlug(moved, isOver(slug, seconds(slug)) ? become(slug, "crawl") : slug);

const retreat: ActStep = (moved, slug, _scene, seconds) => {
  if (isOver(slug, SLUG.retreatSeconds)) return withSlug(moved, become(slug, "crawl"));
  const meters = slugSpeed(moved.farm) * SLUG.retreatSpeed * seconds;
  const { x, z } = pushed(moved.farm, slug, along(slug, slug.angle, meters));
  return withSlug(moved, { ...slug, x, z });
};

/** Full, it crawls off the farm and is gone. A wall in its way is chewed through. */
const leave: ActStep = (moved, slug, _scene, seconds) => {
  const exit = wayOut(slug, moved.farm.land);
  if (distance(slug, exit) <= 0.01) return withoutSlug(moved, slug);
  return crawlTo(moved, { ...slug, full: true }, routeTo(slug, exit, moved.farm.land).next, seconds);
};

/** What each act does on one tick. A new kind of enemy brings a table of its own. */
const ACTS: Readonly<Record<SlugAct, ActStep>> = {
  crawl,
  eat,
  windup,
  lunge,
  recover: lying(() => SLUG.recoverSeconds),
  hurt: lying((slug) => (slug.meal > 0 ? SLUG.mealHurtSeconds : SLUG.hurtSeconds)),
  retreat,
  leave,
};

/** A slug `seconds` further into its act, or null while it is staggered: it sways where it is, and hits.ts counts the stagger down. */
export function later(slug: Slug, seconds: number): Slug | null {
  if ((slug.staggered ?? 0) > 0) return null;
  return { ...slug, since: slug.since + seconds, slowed: Math.max(0, slug.slowed - seconds) };
}

function stepSlug(moved: Moved, before: Slug, scene: Scene, seconds: number): Moved {
  // Those have acts of their own: see bloated.ts.
  const slug = before.bloated ? null : later(before, seconds);
  return slug ? ACTS[slug.act](moved, slug, scene, seconds) : moved;
}

export function stepSlugs(moved: Moved, players: readonly Player[], seconds: number): Moved {
  const { slugs, beetles, spitters } = moved.farm;
  const rivals = [...slugs.filter(({ full }) => !full), ...beetles, ...spitters].map(({ id, x, z }) => ({ id, x, z }));
  const scene = { standing: players.filter((player) => player.hp > 0), rivals };
  return moved.farm.slugs.reduce<Moved>((next, slug) => stepSlug(next, slug, scene, seconds), moved);
}
