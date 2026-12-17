import { along, pushed } from "./enemies";
import { become } from "./slugs";
import { type Crow, distance, type EnemyKind, type Farm, type GameEvent, type Gun, type Patch, type Player, type Point, type Slot, type Slug, type Spot } from "./state";
import { CROW, FINISH, KNOCKBACK, POISE, PULP_SLOW, SLUG, WEAK_DAMAGE } from "./tuning";

/** One shot landing on one enemy. `angle` is the way it is knocked; `from` is where it was fired. */
export interface Blow {
  readonly gun: Gun;
  readonly angle: number;
  readonly slot: Slot | null;
  readonly from?: Point;
}

/** What every enemy has for poise and weak points. */
interface Poised extends Point {
  readonly hp: number;
  readonly act: string;
  readonly angle: number;
  readonly poise?: number;
  readonly staggered?: number;
  readonly sinceHit?: number;
}

/** Whether a shot flying along `blowAngle` came from behind something facing `facing`, within `arc` radians either side. */
export function isFromBehind(facing: number, blowAngle: number, arc: number): boolean {
  const off = Math.atan2(Math.sin(blowAngle - facing), Math.cos(blowAngle - facing));
  return Math.abs(off) <= arc;
}

/**
 * Where a blow lands on each kind, by its act and the way the blow flies. Beetles and spitters add a line here:
 * armor in front and on the sides is `isFromBehind(beetle.angle, angle, arc) ? "weak" : "armor"`.
 */
const SPOTS: { readonly [Kind in EnemyKind]: (enemy: Poised, angle: number) => Spot } = {
  // Lying flat after a lunge.
  slug: ({ act }) => (act === "recover" ? "weak" : "plain"),
  // Busy on the ground.
  crow: ({ act }) => (act === "peck" || act === "carry" ? "weak" : "plain"),
};

/** How much of a blow gets through where it lands. */
const shareAt = (spot: Spot, gun: Gun): number => (spot === "weak" ? WEAK_DAMAGE : spot === "armor" ? (gun.armored ?? 1) : 1);

interface Weighed {
  readonly damage: number;
  readonly poise: number;
  readonly spot: Spot;
}

/** The damage and poise one blow takes off this enemy. */
function weigh(kind: EnemyKind, enemy: Poised, { gun, angle }: Blow): Weighed {
  const spot = SPOTS[kind](enemy, angle);
  const staggered = (enemy.staggered ?? 0) > 0 ? POISE.staggeredDamage : 1;
  // A weak point doubles the damage, not the poise; armor takes off both.
  const poise = (gun.poise ?? 0) * (spot === "armor" ? (gun.armored ?? 1) : 1);
  return { damage: gun.damage * shareAt(spot, gun) * staggered, poise, spot };
}

/** Poise after a blow, and whether it just staggered. Within `staggersWithin` of the shooter, any hit staggers at once. */
function shaken<T extends Poised>(kind: EnemyKind, enemy: T, poise: number, blow: Blow): { readonly next: T; readonly staggers: boolean } {
  const most = POISE.most[kind];
  const isClose = (blow.gun.staggersWithin ?? 0) > 0 && blow.from !== undefined && distance(blow.from, enemy) <= (blow.gun.staggersWithin ?? 0);
  const left = (enemy.poise ?? most) - poise;
  const staggers = most > 0 && (enemy.staggered ?? 0) === 0 && (left <= 0 || isClose);
  // A stagger fills poise again, ready for the next one.
  const next = { ...enemy, sinceHit: 0, poise: staggers ? most : Math.max(0, left), staggered: staggers ? POISE.stagger : (enemy.staggered ?? 0) };
  return { next, staggers };
}

const staggerEvent = (enemy: EnemyKind, { id, x, z }: Point & { readonly id: number }): GameEvent => ({ type: "staggered", enemy, id, x, z });

export interface Struck {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
  /** Health it actually lost. */
  readonly damage: number;
  /** Poise it lost. */
  readonly poise: number;
  readonly weak: boolean;
  readonly armored: boolean;
}

/** Bursts push hardest, bolts less, seeds barely. */
function knockOf({ splash, pierces }: Gun): number {
  if (splash > 0) return KNOCKBACK.burst;
  return pierces ? KNOCKBACK.bolt : KNOCKBACK.seed;
}

/** Bolts and bursts break off a windup; seeds do not. */
const isHeavy = ({ splash, pierces }: Gun) => splash > 0 || pierces;

/** How a slug's act changes when hit. */
function reaction(slug: Slug, { gun, angle, slot }: Blow): Slug {
  if (slug.act === "windup" && isHeavy(gun)) return become(slug, "hurt");
  const shy = slug.temper === "shy" && !slug.full && (slug.act === "crawl" || slug.act === "eat");
  // Off to one side, so it comes back another way.
  if (shy) return become(slug, "retreat", { angle: angle + (slug.id % 2 === 0 ? 1 : -1) * SLUG.retreatTurn });
  // Turrets alone cannot keep a slug from its meal; that takes a player.
  return slug.act === "eat" && slot !== null ? become(slug, "hurt") : slug;
}

/** A greedy or bold slug turns on whoever shot it from close by. */
function provoked(slug: Slug, slot: Slot | null, players: readonly Player[]): Slot | null {
  const shooter = players.find((each) => each.slot === slot);
  if (!shooter || slug.temper === "shy" || slug.full || distance(shooter, slug) > SLUG.provokeRange) return slug.foe;
  return shooter.slot;
}

function strikeSlug(farm: Farm, players: readonly Player[], slug: Slug, blow: Blow): Struck {
  const { damage, poise, spot } = weigh("slug", slug, blow);
  const marks = { poise, weak: spot === "weak", armored: spot === "armor" };
  const hp = slug.hp - damage;
  if (hp <= 0) return { farm: { ...farm, slugs: farm.slugs.filter((each) => each !== slug) }, events: [], damage: slug.hp, ...marks };
  const { x, z } = pushed(farm, slug, along(slug, blow.angle, knockOf(blow.gun)));
  const reacted = reaction(slug, blow);
  const moved: Slug = { ...reacted, x, z, hp, slowed: Math.max(slug.slowed, blow.gun.slowSeconds), foe: provoked(slug, blow.slot, players) };
  const { next, staggers } = shaken("slug", moved, poise, blow);
  const broke = reacted.act === "hurt" && slug.act !== "hurt" ? [{ type: "interrupted", id: slug.id } as const] : [];
  const events = [...broke, ...(staggers ? [staggerEvent("slug", next)] : [])];
  return { farm: { ...farm, slugs: farm.slugs.map((each) => (each === slug ? next : each)) }, events, damage, ...marks };
}

/** A crow carrying a crop lets go of it at any hit, and the crop lands in the farm's harvest. */
function drop(farm: Farm, crow: Crow): Struck {
  if (!crow.loot) return { farm, events: [], damage: 0, poise: 0, weak: false, armored: false };
  const crops = { ...farm.crops, [crow.loot]: farm.crops[crow.loot] + 1 };
  return { farm: { ...farm, crops }, events: [{ type: "dropped", id: crow.id, crop: crow.loot, x: crow.x, z: crow.z }], damage: 0, poise: 0, weak: false, armored: false };
}

/** How a crow's act changes when hit: before its theft it flees and tries again, at most twice; after, it gives up. */
function scare(crow: Crow): Crow {
  const isLate = crow.act === "carry" || crow.act === "leave" || crow.scares >= CROW.tries;
  if (isLate) return { ...crow, act: "leave", since: 0, loot: null, full: true };
  return crow.act === "flee" ? crow : { ...crow, act: "flee", since: 0, target: null, scares: crow.scares + 1 };
}

function strikeCrow(farm: Farm, crow: Crow, blow: Blow): Struck {
  const { damage, poise, spot } = weigh("crow", crow, blow);
  const marks = { poise, weak: spot === "weak", armored: spot === "armor" };
  const dropped = drop(farm, crow);
  const hp = crow.hp - damage;
  const crows = dropped.farm.crows;
  if (hp <= 0) return { ...dropped, farm: { ...dropped.farm, crows: crows.filter((each) => each !== crow) }, damage: crow.hp, ...marks };
  const knocked = along(crow, blow.angle, knockOf(blow.gun));
  const next: Crow = { ...scare(crow), ...knocked, hp, slowed: Math.max(crow.slowed, blow.gun.slowSeconds), sinceHit: 0 };
  return { ...dropped, farm: { ...dropped.farm, crows: crows.map((each) => (each === crow ? next : each)) }, damage, ...marks };
}

/** What one hit does to the slug or crow with this id. Nothing if it is already gone. */
export function strikeEnemy(farm: Farm, players: readonly Player[], id: number, blow: Blow): Struck {
  const slug = farm.slugs.find((each) => each.id === id);
  if (slug) return strikeSlug(farm, players, slug, blow);
  const crow = farm.crows.find((each) => each.id === id);
  return crow ? strikeCrow(farm, crow, blow) : { farm, events: [], damage: 0, poise: 0, weak: false, armored: false };
}

/** Poise comes back after a quiet while, and a stagger wears off. Then nothing changes until the next hit. */
function settle<T extends Poised>(kind: EnemyKind, enemy: T, seconds: number): T {
  const most = POISE.most[kind];
  const staggered = enemy.staggered ?? 0;
  const sinceHit = enemy.sinceHit ?? POISE.back;
  if (staggered === 0 && sinceHit >= POISE.back && (enemy.poise ?? most) === most) return enemy;
  const later = Math.min(POISE.back, sinceHit + seconds);
  // Fields stay once set, so snapshots that send only what is there never miss one going away.
  return { ...enemy, staggered: Math.max(0, staggered - seconds), sinceHit: later, poise: later >= POISE.back ? most : enemy.poise };
}

/** Slugs in pulp stay slowed a moment after. */
function stuckIn(patches: readonly Patch[], slug: Slug): Slug {
  const isIn = patches.some((patch) => distance(patch, slug) <= patch.radius);
  return isIn && slug.slowed < PULP_SLOW ? { ...slug, slowed: PULP_SLOW } : slug;
}

/** Each tick: poise and staggers, and pulp that slows slugs until it dries. */
export function settleHits(farm: Farm, seconds: number): Farm {
  const patches = farm.patches.length === 0 ? farm.patches : farm.patches.map((each) => ({ ...each, since: each.since + seconds })).filter((each) => each.since < each.seconds);
  const slugs = farm.slugs.map((slug) => stuckIn(patches, settle("slug", slug, seconds)));
  const crows = farm.crows.map((crow) => settle("crow", crow, seconds));
  return { ...farm, slugs, crows, patches };
}

/** A staggered enemy within reach of a finishing blow, the nearest first. */
export function finishable(farm: Farm, player: Point): { readonly enemy: EnemyKind; readonly id: number } | null {
  const all = [...farm.slugs.map((each) => ({ enemy: "slug" as const, each })), ...farm.crows.map((each) => ({ enemy: "crow" as const, each }))];
  const near = all.filter(({ each }) => (each.staggered ?? 0) > 0 && distance(player, each) <= FINISH.reach);
  const [first] = near.sort((a, b) => distance(player, a.each) - distance(player, b.each));
  return first ? { enemy: first.enemy, id: first.each.id } : null;
}

/** Takes the enemy off the farm. Beetles will take FINISH damage instead of dying. */
export function finishOff(farm: Farm, id: number): Struck & { readonly at: Point } {
  const enemy = [...farm.slugs, ...farm.crows].find((each) => each.id === id);
  const marks = { poise: 0, weak: false, armored: false };
  if (!enemy) return { farm, events: [], damage: 0, ...marks, at: { x: 0, z: 0 } };
  const dropped = "loot" in enemy ? drop(farm, enemy) : { farm, events: [] };
  const left = { ...dropped.farm, slugs: dropped.farm.slugs.filter((each) => each !== enemy), crows: dropped.farm.crows.filter((each) => each !== enemy) };
  return { farm: left, events: dropped.events, damage: enemy.hp, ...marks, at: { x: enemy.x, z: enemy.z } };
}
