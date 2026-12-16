import {
  type CropCounts,
  type CropId,
  distance,
  type GameEvent,
  mapChanged,
  nearest,
  type Player,
  type Shot,
  type Slug,
  total,
  type World,
} from "./state";
import { PLAYER_MAX_HP, REVIVE_REACH, REVIVE_SECONDS, REVIVED_HP, SHOOTER, SLUG } from "./tuning";

/** Uses up one piece of whatever there is most of. */
function spendAmmo(byproducts: CropCounts): CropCounts {
  const [most] = (Object.entries(byproducts) as [CropId, number][]).sort(([, a], [, b]) => b - a);
  return most ? { ...byproducts, [most[0]]: most[1] - 1 } : byproducts;
}

function pullTriggers(world: World, seconds: number): World {
  let { farm } = world;
  const shots = [...world.shots];
  const events = [...world.events];
  const players = mapChanged(world.players, (player) => {
    const cooldown = Math.max(0, player.cooldown - seconds);
    if (!(player.firing || player.tapped) || cooldown > 0 || total(farm.byproducts) === 0) {
      return cooldown === player.cooldown ? player : { ...player, cooldown };
    }
    const { slot, x, z, angle } = player;
    farm = { ...farm, byproducts: spendAmmo(farm.byproducts) };
    shots.push({ slot, x, z, angle, range: SHOOTER.range });
    events.push({ type: "shot", slot, x, z, angle });
    return { ...player, tapped: false, cooldown: SHOOTER.cooldown };
  });
  return { farm, players, shots, events };
}

/** The slug a seed touches on its way from `from` to `to`, if any. Checking the whole path stops fast seeds skipping through. */
function slugOnPath(from: Shot, to: Shot, slugs: readonly Slug[]): Slug | undefined {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSquared = dx * dx + dz * dz;
  const touched = slugs.filter((slug) => {
    const along = ((slug.x - from.x) * dx + (slug.z - from.z) * dz) / lengthSquared;
    const t = Math.min(1, Math.max(0, along));
    return distance(slug, { x: from.x + dx * t, z: from.z + dz * t }) <= SLUG.radius;
  });
  return nearest(from, touched);
}

function flyShots(world: World, seconds: number): World {
  if (world.shots.length === 0) return world;
  let { slugs } = world.farm;
  const events = [...world.events];
  const shots = world.shots.flatMap((shot) => {
    const step = Math.min(shot.range, SHOOTER.speed * seconds);
    const moved = {
      ...shot,
      x: shot.x + Math.cos(shot.angle) * step,
      z: shot.z + Math.sin(shot.angle) * step,
      range: shot.range - step,
    };
    const target = slugOnPath(shot, moved, slugs);
    if (!target) return moved.range > 0 ? [moved] : [];
    const hp = target.hp - SHOOTER.damage;
    slugs = hp > 0 ? slugs.map((slug) => (slug === target ? { ...slug, hp } : slug)) : slugs.filter((slug) => slug !== target);
    events.push({ type: hp > 0 ? "hit" : "killed", slug: target.id, slot: shot.slot, x: target.x, z: target.z });
    return [];
  });
  return { ...world, farm: { ...world.farm, slugs }, shots, events };
}

function bite(world: World, seconds: number): World {
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    if (player.hp === 0) return player;
    const biting = world.farm.slugs.filter((slug) => !slug.full && distance(slug, player) <= SLUG.radius).length;
    if (biting === 0) return player;
    const hp = Math.max(0, player.hp - biting * SLUG.biteDamage * seconds);
    if (hp > 0) return { ...player, hp };
    events.push({ type: "downed", slot: player.slot });
    return { ...player, hp, firing: false, tapped: false, reviving: false, chopping: null };
  });
  return players === world.players ? world : { ...world, players, events: [...world.events, ...events] };
}

function revive(world: World, seconds: number): World {
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player): Player => {
    if (player.hp > 0) return player;
    const helped = world.players.some(
      (other) => other !== player && other.reviving && other.hp > 0 && distance(other, player) <= REVIVE_REACH,
    );
    if (!helped) return player.revive === 0 ? player : { ...player, revive: 0 };
    const progress = player.revive + seconds;
    if (progress < REVIVE_SECONDS) return { ...player, revive: progress };
    events.push({ type: "revived", slot: player.slot });
    return { ...player, revive: 0, hp: Math.min(REVIVED_HP, PLAYER_MAX_HP) };
  });
  return players === world.players ? world : { ...world, players, events: [...world.events, ...events] };
}

export function stepCombat(world: World, seconds: number): World {
  return revive(bite(flyShots(pullTriggers(world, seconds), seconds), seconds), seconds);
}
