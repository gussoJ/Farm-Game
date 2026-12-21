import { squareCenter } from "./field";
import {
  type CraftedWeapon,
  type CropCounts,
  type CropId,
  distance,
  type Farm,
  type GameEvent,
  type Gun,
  mapChanged,
  nearest,
  type Player,
  seatFarm,
  type Shot,
  type Tool,
  type Weapon,
  type World,
} from "./state";
import { blockedAlong } from "./shots";
import { BLUNDERBUSS, CROSSBOW, MORTAR, PERFECT, SHOOTER, TURRET } from "./tuning";

/** Less cooldown than this, in seconds, is a rounding leftover. */
const READY = 1e-9;
const DIRECT = { pierces: false, splash: 0, slowSeconds: 0 } as const;
const TURRET_GUN: Gun = { ...DIRECT, ...TURRET };
/** The only byproduct each crafted weapon takes. The Seed Shooter never runs out. */
export const AMMO: Readonly<Record<CraftedWeapon, CropId>> = { crossbow: "carrot", mortar: "tomato", blunderbuss: "pumpkin" };
/** Weapons that slow the walk. */
export function isWeapon(tool: Tool): tool is Weapon {
  return tool === "shooter" || tool === "crossbow" || tool === "mortar" || tool === "blunderbuss";
}

/** How a weapon shoots at the farm's current level, or null if nobody has crafted it. */
export function gunOf(weapon: Weapon, { weapons }: Pick<Farm, "weapons">): Gun | null {
  if (weapon === "shooter") return { ...DIRECT, ...SHOOTER };
  const { poise, armored } = weapon === "crossbow" ? CROSSBOW : weapon === "mortar" ? MORTAR : BLUNDERBUSS;
  const level = (weapon === "crossbow" ? CROSSBOW : weapon === "mortar" ? MORTAR : BLUNDERBUSS).levels[weapons[weapon] - 1];
  if (!level) return null;
  const { damage, cooldown } = level;
  const extra = { splash: 0, slowSeconds: 0, ricochet: 0, pulp: 0, staggersWithin: 0, ...level };
  const { splash, slowSeconds, ricochet, pulp, staggersWithin } = extra;
  return { damage, cooldown, splash, slowSeconds, ricochet, pulp, staggersWithin, poise, armored, pierces: weapon === "crossbow" };
}

/** Shots left for a weapon. The Seed Shooter never runs dry, so a pair can always fight. */
export function ammoFor(weapon: Weapon, byproducts: CropCounts): number {
  return weapon === "shooter" ? Number.POSITIVE_INFINITY : byproducts[AMMO[weapon]];
}

/** What is held once this weapon has nothing left to shoot: the Seed Shooter, so a click in a fight always shoots something. */
export function handOver(weapon: Weapon, byproducts: CropCounts): Weapon {
  return ammoFor(weapon, byproducts) > 0 ? weapon : "shooter";
}

/** Uses up the weapon's own ammo. The Seed Shooter spends nothing, so what the farm grew is kept for the others. */
function spendAmmo(weapon: Weapon, byproducts: CropCounts): CropCounts {
  if (weapon === "shooter") return byproducts;
  return { ...byproducts, [AMMO[weapon]]: byproducts[AMMO[weapon]] - 1 };
}

/** Meters a shot flies if nothing stops it. The mortar lands where the player aims. */
export function flightDistance(weapon: Weapon, aimDistance: number): number {
  if (weapon === "mortar") return Math.min(MORTAR.range, aimDistance);
  return { shooter: SHOOTER, crossbow: CROSSBOW, blunderbuss: BLUNDERBUSS }[weapon].range;
}

/** Meters this player's shot flies if no enemy stops it: to the end of its range, or to the first oak, boulder or hay in the way. */
export function shotReach({ x, z, angle, aimDistance }: Pick<Player, "x" | "z" | "angle" | "aimDistance">, weapon: Weapon): number {
  const meters = flightDistance(weapon, aimDistance);
  if (weapon === "mortar") return meters;
  const blocked = blockedAlong({ x, z }, { x: x + Math.cos(angle) * meters, z: z + Math.sin(angle) * meters });
  return meters * (blocked ?? 1);
}

/** Ways the blunderbuss's seeds fly: evenly over its cone. */
export function spread(angle: number, seeds: number): readonly number[] {
  return Array.from({ length: seeds }, (_, index) => angle + BLUNDERBUSS.cone * ((2 * index) / (seeds - 1) - 1));
}

/** Seeds in one shot of the blunderbuss at the farm's level; every other weapon fires one. */
const seedsOf = (weapon: Weapon, { weapons }: Pick<Farm, "weapons">): number =>
  weapon === "blunderbuss" ? (BLUNDERBUSS.levels[weapons.blunderbuss - 1]?.seeds ?? 1) : 1;

function shotsFrom(player: Player, weapon: Weapon, gun: Gun, seeds: number): readonly Shot[] {
  const { slot, x, z, angle, aimDistance } = player;
  const meters = flightDistance(weapon, aimDistance);
  const seconds = weapon === "mortar" ? MORTAR.flightSeconds : meters / { shooter: SHOOTER, crossbow: CROSSBOW, blunderbuss: BLUNDERBUSS }[weapon].speed;
  const shot = { slot, gun, x, z, from: { x, z }, speed: meters / seconds, seconds, struck: [] };
  return seeds === 1 ? [{ ...shot, angle }] : spread(angle, seeds).map((each) => ({ ...shot, angle: each }));
}

/** After a perfect dodge the next shot hits twice as hard. The blunderbuss throws its shooter back. */
function fired(player: Player, weapon: Weapon, gun: Gun): Player {
  const kick = weapon === "blunderbuss" ? BLUNDERBUSS.kick : 0;
  const knock = { x: player.knock.x - Math.cos(player.angle) * kick, z: player.knock.z - Math.sin(player.angle) * kick };
  return { ...player, tapped: false, cooldown: gun.cooldown, empowered: 0, knock };
}

const empower = (gun: Gun, player: Player): Gun =>
  player.empowered > 0 ? { ...gun, damage: gun.damage * PERFECT.power, poise: (gun.poise ?? 0) * PERFECT.power } : gun;

export function pullTriggers(world: World, seconds: number): World {
  let { farm } = world;
  const shots: Shot[] = [];
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    // A rounding leftover must not cost a whole tick, or the rhythm would slow down.
    const cooldown = player.cooldown - seconds < READY ? 0 : player.cooldown - seconds;
    const empowered = Math.max(0, player.empowered - seconds);
    const { slot, x, z, angle } = player;
    const own = seatFarm(farm, slot);
    const weapon = isWeapon(player.tool) ? handOver(player.tool, own.byproducts) : player.tool;
    // The dry click tells the player why the Seed Shooter is suddenly in their hands.
    if (weapon !== player.tool) events.push({ type: "empty", slot });
    const gun = isWeapon(weapon) ? gunOf(weapon, own) : null;
    const isShooting = (player.firing || player.tapped) && cooldown === 0 && player.roll === 0;
    if (!isShooting || !isWeapon(weapon) || !gun) {
      const isSame = cooldown === player.cooldown && empowered === player.empowered && weapon === player.tool;
      return isSame ? player : { ...player, tool: weapon, cooldown, empowered };
    }
    const spent = { ...own, byproducts: spendAmmo(weapon, own.byproducts) };
    if (spent.byproducts !== own.byproducts) farm = seatFarm(spent, slot);
    shots.push(...shotsFrom(player, weapon, empower(gun, player), seedsOf(weapon, own)));
    events.push({ type: "shot", slot, weapon, x, z, angle, distance: shotReach(player, weapon) });
    const next = handOver(weapon, spent.byproducts);
    if (next !== weapon) events.push({ type: "empty", slot });
    return fired({ ...player, tool: next }, weapon, gun);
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
    const target = cooldown === 0 ? nearest(post, [...farm.slugs, ...farm.beetles, ...farm.spitters]) : undefined;
    if (!target || distance(post, target) > TURRET.range) return cooldown === turret.cooldown ? turret : { ...turret, cooldown };
    const angle = Math.atan2(target.z - post.z, target.x - post.x);
    shots.push({ ...post, from: post, slot: null, gun: TURRET_GUN, angle, speed: TURRET.speed, seconds: TURRET.range / TURRET.speed, struck: [] });
    events.push({ type: "turretShot", turret: turret.id, ...post, angle });
    return { ...turret, cooldown: TURRET.cooldown };
  });
  if (structures === farm.structures) return world;
  return { ...world, farm: { ...farm, structures }, shots: [...world.shots, ...shots], events: [...world.events, ...events] };
}
