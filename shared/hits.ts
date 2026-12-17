import { along, pushed } from "./enemies";
import { become } from "./slugs";
import { type Crow, distance, type Farm, type GameEvent, type Gun, type Player, type Slot, type Slug } from "./state";
import { CROW, KNOCKBACK, SLUG } from "./tuning";

/** One shot landing on one enemy. `angle` is the way it is knocked. */
export interface Blow {
  readonly gun: Gun;
  readonly angle: number;
  readonly slot: Slot | null;
}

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
  const damage = blow.gun.damage * (slug.act === "recover" ? SLUG.recoverDamage : 1);
  const hp = slug.hp - damage;
  if (hp <= 0) return { farm: { ...farm, slugs: farm.slugs.filter((each) => each !== slug) }, events: [], damage: slug.hp, poise: 0, weak: false, armored: false };
  const { x, z } = pushed(farm, slug, along(slug, blow.angle, knockOf(blow.gun)));
  const reacted = reaction(slug, blow);
  const next: Slug = { ...reacted, x, z, hp, slowed: Math.max(slug.slowed, blow.gun.slowSeconds), foe: provoked(slug, blow.slot, players) };
  const broke = reacted.act === "hurt" && slug.act !== "hurt" ? [{ type: "interrupted", id: slug.id } as const] : [];
  return { farm: { ...farm, slugs: farm.slugs.map((each) => (each === slug ? next : each)) }, events: broke, damage, poise: 0, weak: false, armored: false };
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
  const dropped = drop(farm, crow);
  const hp = crow.hp - blow.gun.damage;
  const crows = dropped.farm.crows;
  if (hp <= 0) return { ...dropped, farm: { ...dropped.farm, crows: crows.filter((each) => each !== crow) }, damage: crow.hp, poise: 0, weak: false, armored: false };
  const knocked = along(crow, blow.angle, knockOf(blow.gun));
  const next: Crow = { ...scare(crow), ...knocked, hp, slowed: Math.max(crow.slowed, blow.gun.slowSeconds) };
  return { ...dropped, farm: { ...dropped.farm, crows: crows.map((each) => (each === crow ? next : each)) }, damage: blow.gun.damage, poise: 0, weak: false, armored: false };
}

/** What one hit does to the slug or crow with this id. Nothing if it is already gone. */
export function strikeEnemy(farm: Farm, players: readonly Player[], id: number, blow: Blow): Struck {
  const slug = farm.slugs.find((each) => each.id === id);
  if (slug) return strikeSlug(farm, players, slug, blow);
  const crow = farm.crows.find((each) => each.id === id);
  return crow ? strikeCrow(farm, crow, blow) : { farm, events: [], damage: 0, poise: 0, weak: false, armored: false };
}
