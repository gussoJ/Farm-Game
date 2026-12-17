import { squareCenter } from "./field";
import {
  type CropCounts,
  type CropId,
  distance,
  type Farm,
  type GameEvent,
  type Gun,
  mapChanged,
  nearest,
  type Player,
  type Shot,
  type Tool,
  total,
  type Weapon,
  type World,
} from "./state";
import { blockedAlong } from "./shots";
import { CROSSBOW, MORTAR, SHOOTER, TURRET } from "./tuning";

/** Less cooldown than this, in seconds, is a rounding leftover. */
const READY = 1e-9;
const DIRECT = { pierces: false, splash: 0, slowSeconds: 0 } as const;
const TURRET_GUN: Gun = { ...DIRECT, ...TURRET };
/** The only byproduct each crafted weapon takes. The Seed Shooter takes anything. */
const AMMO = { crossbow: "carrot", mortar: "tomato" } as const;

export function isWeapon(tool: Tool): tool is Weapon {
  return tool === "shooter" || tool === "crossbow" || tool === "mortar";
}

/** How a weapon shoots at the farm's current level, or null if nobody has crafted it. */
export function gunOf(weapon: Weapon, { weapons }: Pick<Farm, "weapons">): Gun | null {
  if (weapon === "shooter") return { ...DIRECT, ...SHOOTER };
  if (weapon === "crossbow") {
    const level = CROSSBOW.levels[weapons.crossbow - 1];
    return level ? { ...DIRECT, ...level, pierces: true } : null;
  }
  const level = MORTAR.levels[weapons.mortar - 1];
  return level ? { ...DIRECT, ...level } : null;
}

/** Shots left for a weapon. */
export function ammoFor(weapon: Weapon, byproducts: CropCounts): number {
  return weapon === "shooter" ? total(byproducts) : byproducts[AMMO[weapon]];
}

/** Uses up the weapon's own ammo, or for the Seed Shooter whatever there is most of. */
function spendAmmo(weapon: Weapon, byproducts: CropCounts): CropCounts {
  const [most] = (Object.entries(byproducts) as [CropId, number][]).sort(([, a], [, b]) => b - a);
  const crop = weapon === "shooter" ? most?.[0] : AMMO[weapon];
  return crop ? { ...byproducts, [crop]: byproducts[crop] - 1 } : byproducts;
}

/** Meters a shot flies if nothing stops it. The mortar lands where the player aims. */
export function flightDistance(weapon: Weapon, aimDistance: number): number {
  if (weapon === "mortar") return Math.min(MORTAR.range, aimDistance);
  return weapon === "crossbow" ? CROSSBOW.range : SHOOTER.range;
}

/** Meters this player's shot flies if no enemy stops it: to the end of its range, or to the first oak, boulder or hay in the way. */
export function shotReach({ x, z, angle, aimDistance }: Pick<Player, "x" | "z" | "angle" | "aimDistance">, weapon: Weapon): number {
  const meters = flightDistance(weapon, aimDistance);
  if (weapon === "mortar") return meters;
  const blocked = blockedAlong({ x, z }, { x: x + Math.cos(angle) * meters, z: z + Math.sin(angle) * meters });
  return meters * (blocked ?? 1);
}

function shotFrom(player: Player, weapon: Weapon, gun: Gun): Shot {
  const { slot, x, z, angle, aimDistance } = player;
  const meters = flightDistance(weapon, aimDistance);
  const seconds = weapon === "mortar" ? MORTAR.flightSeconds : meters / (weapon === "crossbow" ? CROSSBOW : SHOOTER).speed;
  return { slot, gun, x, z, angle, speed: meters / seconds, seconds, struck: [] };
}

export function pullTriggers(world: World, seconds: number): World {
  let { farm } = world;
  const shots: Shot[] = [];
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    // A rounding leftover must not cost a whole tick, or the rhythm would slow down.
    const cooldown = player.cooldown - seconds < READY ? 0 : player.cooldown - seconds;
    const { slot, x, z, angle, tool: weapon } = player;
    const gun = isWeapon(weapon) ? gunOf(weapon, farm) : null;
    const isShooting = (player.firing || player.tapped) && cooldown === 0 && player.roll === 0;
    if (!isShooting || !isWeapon(weapon) || !gun || ammoFor(weapon, farm.byproducts) === 0) {
      return cooldown === player.cooldown ? player : { ...player, cooldown };
    }
    farm = { ...farm, byproducts: spendAmmo(weapon, farm.byproducts) };
    shots.push(shotFrom(player, weapon, gun));
    events.push({ type: "shot", slot, weapon, x, z, angle, distance: shotReach(player, weapon) });
    return { ...player, tapped: false, cooldown: gun.cooldown };
  });
  if (players === world.players) return world;
  return { farm, players, shots: [...world.shots, ...shots], events: [...world.events, ...events] };
}

/** Each turret shoots the nearest slug it can see. Crows are up to the players. */
export function fireTurrets(world: World, seconds: number): World {
  const { farm } = world;
  const shots: Shot[] = [];
  const events: GameEvent[] = [];
  const structures = mapChanged(farm.structures, (turret) => {
    if (turret.kind !== "turret") return turret;
    const cooldown = Math.max(0, turret.cooldown - seconds);
    const post = squareCenter(turret.square);
    const target = cooldown === 0 ? nearest(post, farm.slugs) : undefined;
    if (!target || distance(post, target) > TURRET.range) return cooldown === turret.cooldown ? turret : { ...turret, cooldown };
    const angle = Math.atan2(target.z - post.z, target.x - post.x);
    shots.push({ ...post, slot: null, gun: TURRET_GUN, angle, speed: TURRET.speed, seconds: TURRET.range / TURRET.speed, struck: [] });
    events.push({ type: "turretShot", turret: turret.id, ...post, angle });
    return { ...turret, cooldown: TURRET.cooldown };
  });
  if (structures === farm.structures) return world;
  return { ...world, farm: { ...farm, structures }, shots: [...world.shots, ...shots], events: [...world.events, ...events] };
}
