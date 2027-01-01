import {
  type BlueprintId,
  type CraftedWeapon,
  type CropCounts,
  type CropId,
  type Farm,
  type GameEvent,
  type Gun,
  mapChanged,
  type Player,
  type Point,
  seatFarm,
  type Shot,
  type Slot,
  type Tool,
  type Weapon,
  type World,
} from "./state";
import { blockedAlong } from "./shots";
import { type Body, bodyIn, isHeavy } from "./skills";
import { BLUEPRINT_EFFECTS, BLUNDERBUSS, CROSSBOW, MORTAR, PERFECT, ROLL, SHOOTER, SKILLS, TICK_HZ, TIMING, WOBBLER } from "./tuning";
import { fittedTo } from "./workshop";

/** Less cooldown than this, in seconds, is a rounding leftover. */
const READY = 1e-9;
const DIRECT = { pierces: false, splash: 0, slowSeconds: 0 } as const;
const STRAIGHT = { shooter: SHOOTER, crossbow: CROSSBOW, blunderbuss: BLUNDERBUSS } as const;
/** The only byproduct each crafted weapon takes. The Seed Shooter never runs out, and the Pink Wobbler shoots nothing. */
export const AMMO: Readonly<Record<CraftedWeapon, CropId>> = { crossbow: "carrot", mortar: "tomato", blunderbuss: "pumpkin" };
const takesAmmo = (weapon: Weapon): weapon is CraftedWeapon => weapon in AMMO;
/** What decides how a weapon shoots: the seat's level of it, the blueprint the seat fitted to it, and the seat's skills. Pass `seatFarm(farm, slot)`. */
type Arsenal = Pick<Farm, "weapons"> & Fittings;
type Fittings = Pick<Farm, "fitted" | "outfit" | "skills">;
type ShotEvent = Extract<GameEvent, { type: "shot" | "swung" }>;
/** Who shoots, from where, and at what. */
type Aim = Pick<Player, "slot" | "x" | "z" | "angle" | "aimDistance">;

/** Weapons that slow the walk. */
export function isWeapon(tool: Tool): tool is Weapon {
  return tool === "shooter" || tool === "wobbler" || tool === "crossbow" || tool === "mortar" || tool === "blunderbuss";
}

/** The blueprint a weapon holds. No blueprint fits the Pink Wobbler. */
const fitOf = (farm: Fittings, weapon: Weapon): BlueprintId | null => (weapon === "wobbler" ? null : fittedTo(farm, weapon));

/** A blunderbuss with the spring stock. Its shots come with a move, so the client can show the throw exactly: see `fireSprung`. */
export const isSprung = (farm: Fittings, tool: Tool): boolean => tool === "blunderbuss" && fittedTo(farm, "blunderbuss") === "springStock";

/** Seeds in one shot of the blunderbuss at the farm's level; every other weapon fires one. */
const seedsOf = (weapon: Weapon, { weapons }: Pick<Farm, "weapons">): number =>
  weapon === "blunderbuss" ? (BLUNDERBUSS.levels[weapons.blunderbuss - 1]?.seeds ?? 1) : 1;

const scaled = (gun: Gun, share: number): Gun => ({ ...gun, damage: gun.damage * share, poise: (gun.poise ?? 0) * share });

/** What the blueprint a weapon holds changes about each thing it fires. */
function refitted(gun: Gun, weapon: Weapon, farm: Arsenal): Gun {
  const { rapid, slugShotShare, tripleShare, twinBoltsShare } = BLUEPRINT_EFFECTS;
  switch (fitOf(farm, weapon)) {
    case "twinBolts":
      return scaled(gun, twinBoltsShare);
    case "barbed":
      return { ...gun, bleeds: true };
    case "sticky":
      return { ...gun, sticks: true };
    case "triple":
      return scaled(gun, tripleShare);
    case "slugShot":
      return { ...scaled(gun, seedsOf(weapon, farm) * slugShotShare), armored: 1 };
    case "rapid":
      return { ...gun, cooldown: gun.cooldown * rapid.cooldown, poise: (gun.poise ?? 0) * rapid.poise };
    case "marker":
      return { ...gun, marks: true };
    default:
      return gun;
  }
}

/** A gun with no shot: one swing of the Pink Wobbler at this level, or null if this seat never found one. */
function swingOf({ weapons }: Pick<Farm, "weapons">): Gun | null {
  const level = WOBBLER.levels[(weapons.wobbler ?? 0) - 1];
  const { reach, arc, poise, armored, shove } = WOBBLER;
  return level ? { ...DIRECT, ...level, poise, armored, push: shove, swing: { reach, arc } } : null;
}

/** How a weapon shoots at the farm's current level, with the blueprint it holds and in this seat's hands, or null if nobody has crafted it. */
export function gunOf(weapon: Weapon, farm: Arsenal): Gun | null {
  const gun = madeGun(weapon, farm);
  if (!gun) return null;
  const { poise, weak, ticksLess, knacks, damage, staggered } = bodyIn(farm);
  const less = weapon in ticksLess ? ticksLess[weapon as CraftedWeapon] : 0;
  const { light, heavy, ...where } = damage;
  const shares = { always: isHeavy(weapon) ? heavy : light, ...where };
  return { ...gun, weapon, cooldown: gun.cooldown - less / TICK_HZ, poise: (gun.poise ?? 0) * poise, weak, shares, staggered, ...(knacks.spotter && { spots: true }), ...(knacks.followThrough && { follows: true }) };
}

/** The same in anyone's hands. */
function madeGun(weapon: Weapon, farm: Arsenal): Gun | null {
  if (weapon === "shooter") return refitted({ ...DIRECT, ...SHOOTER }, weapon, farm);
  if (weapon === "wobbler") return swingOf(farm);
  const { poise, armored } = weapon === "crossbow" ? CROSSBOW : weapon === "mortar" ? MORTAR : BLUNDERBUSS;
  const level = (weapon === "crossbow" ? CROSSBOW : weapon === "mortar" ? MORTAR : BLUNDERBUSS).levels[farm.weapons[weapon] - 1];
  if (!level) return null;
  const { damage, cooldown } = level;
  const extra = { splash: 0, slowSeconds: 0, ricochet: 0, pulp: 0, staggersWithin: 0, ...level };
  const { splash, slowSeconds, ricochet, pulp, staggersWithin } = extra;
  const blast = weapon === "blunderbuss" && { blastWithin: BLUNDERBUSS.blastReach };
  return refitted({ damage, cooldown, splash, slowSeconds, ricochet, pulp, staggersWithin, poise, armored, pierces: weapon === "crossbow", ...blast }, weapon, farm);
}

/** Shots left for a weapon. The Seed Shooter never runs dry, so a pair can always fight. */
export function ammoFor(weapon: Weapon, byproducts: CropCounts): number {
  return takesAmmo(weapon) ? byproducts[AMMO[weapon]] : Number.POSITIVE_INFINITY;
}

/** What is held once this weapon has nothing left to shoot: the Seed Shooter, so a click in a fight always shoots something. */
export function handOver(weapon: Weapon, byproducts: CropCounts): Weapon {
  return ammoFor(weapon, byproducts) > 0 ? weapon : "shooter";
}

/** Uses up the weapon's own ammo. The Seed Shooter spends nothing, so what the farm grew is kept for the others. */
function spendAmmo(weapon: Weapon, byproducts: CropCounts): CropCounts {
  if (!takesAmmo(weapon)) return byproducts;
  return { ...byproducts, [AMMO[weapon]]: byproducts[AMMO[weapon]] - 1 };
}

/** Meters a tomato flies: to where the player aims, as far as the mortar reaches. */
export const lobDistance = (aimDistance: number): number => Math.min(MORTAR.range, aimDistance);

/** Meters a shot flies if nothing stops it. The mortar lands where the player aims. */
export function flightDistance(weapon: Weapon, aimDistance: number, farm: Fittings): number {
  if (weapon === "mortar") return lobDistance(aimDistance);
  if (weapon === "wobbler") return WOBBLER.reach;
  const fitted = fittedTo(farm, weapon);
  if (fitted === "slugShot") return CROSSBOW.range;
  return STRAIGHT[weapon].range * (fitted === "rapid" ? BLUEPRINT_EFFECTS.rapid.range : 1);
}

/** Meters a shot along `angle` flies if no enemy stops it: `meters`, or to the first oak, boulder or hay in the way. */
function reach({ x, z }: Pick<Player, "x" | "z">, angle: number, meters: number, weapon: Weapon): number {
  if (weapon === "mortar") return meters;
  const blocked = blockedAlong({ x, z }, { x: x + Math.cos(angle) * meters, z: z + Math.sin(angle) * meters });
  return meters * (blocked ?? 1);
}

/** Meters this player's shot flies if no enemy stops it: to the end of its range, or to the first oak, boulder or hay in the way. */
export function shotReach(aim: Pick<Player, "x" | "z" | "angle" | "aimDistance">, weapon: Weapon, farm: Fittings): number {
  return reach(aim, aim.angle, flightDistance(weapon, aim.aimDistance, farm), weapon);
}

/** Ways the blunderbuss's seeds fly: evenly over its cone. */
export function spread(angle: number, seeds: number): readonly number[] {
  return Array.from({ length: seeds }, (_, index) => angle + BLUNDERBUSS.cone * ((2 * index) / (seeds - 1) - 1));
}

/** Which way one bolt, seed or shell flies, and how far. */
interface Flight {
  readonly angle: number;
  readonly meters: number;
}

/** Everything one pull of the trigger sends flying. Twin bolts fan out; triple shells land in a row along the aim. */
function flightsOf(farm: Arsenal, weapon: Weapon, { angle, aimDistance }: Pick<Player, "angle" | "aimDistance">): readonly Flight[] {
  const meters = flightDistance(weapon, aimDistance, farm);
  const fitted = fitOf(farm, weapon);
  if (fitted === "twinBolts") return [-1, 1].map((side) => ({ angle: angle + (side * BLUEPRINT_EFFECTS.twinBoltsFan) / 2, meters }));
  if (fitted === "triple") return [-1, 0, 1].map((step) => ({ angle, meters: Math.min(MORTAR.range, Math.max(0, meters + step * BLUEPRINT_EFFECTS.tripleGap)) }));
  if (weapon === "blunderbuss" && fitted !== "slugShot") return spread(angle, seedsOf(weapon, farm)).map((each) => ({ angle: each, meters }));
  return [{ angle, meters }];
}

/** The blunderbuss's cone is one picture, so it says one shot. */
const isCone = (farm: Fittings, weapon: Weapon): boolean => weapon === "blunderbuss" && fittedTo(farm, "blunderbuss") !== "slugShot";

/** What a pull of the trigger says: one shot for each bolt, ball or shell, one for a whole cone, or a swing. The client shows its own with this. */
export function shotEvents(farm: Arsenal, aim: Aim, weapon: Weapon): readonly ShotEvent[] {
  const { slot, x, z } = aim;
  if (weapon === "wobbler") return [{ type: "swung", slot, x, z, angle: aim.angle }];
  const flights = isCone(farm, weapon) ? [{ angle: aim.angle, meters: flightDistance(weapon, aim.aimDistance, farm) }] : flightsOf(farm, weapon, aim);
  return flights.map(({ angle, meters }) => ({ type: "shot", slot, weapon, x, z, angle, distance: reach(aim, angle, meters, weapon) }));
}

function shotsFrom(farm: Arsenal, player: Player, weapon: Weapon, gun: Gun): readonly Shot[] {
  const { slot, x, z } = player;
  // Never seen to fly: `flyShots` lands it on this same tick, so a swing is judged by everything a shot is.
  if (weapon === "wobbler") return [{ slot, gun, x, z, angle: player.angle, from: { x, z }, speed: 0, seconds: 0, struck: [] }];
  return flightsOf(farm, weapon, player).map(({ angle, meters }) => {
    const seconds = weapon === "mortar" ? MORTAR.flightSeconds : meters / STRAIGHT[weapon].speed;
    return { slot, gun, x, z, angle, from: { x, z }, speed: meters / seconds, seconds, struck: [] };
  });
}

/** Meters a shot throws its shooter back. The Seed Shooter and a swing have none, and a spring stock's own move throws instead. */
export function recoilOf(farm: Fittings, weapon: Weapon): number {
  if (!takesAmmo(weapon) || isSprung(farm, weapon)) return 0;
  return { crossbow: CROSSBOW, mortar: MORTAR, blunderbuss: BLUNDERBUSS }[weapon].kick * bodyIn(farm).thrown;
}

/** The step back from a shot along `angle`, as a knock: the server adds it, and the client shows its own at once. */
export function recoil(farm: Fittings, weapon: Weapon, angle: number): Point {
  const meters = recoilOf(farm, weapon);
  return meters === 0 ? { x: 0, z: 0 } : { x: -Math.cos(angle) * meters, z: -Math.sin(angle) * meters };
}

/** After a perfect dodge the next shot hits twice as hard. Every crafted weapon throws its shooter back a little, the blunderbuss a lot. */
function fired(player: Player, weapon: Weapon, gun: Gun, farm: Fittings): Player {
  const back = recoil(farm, weapon, player.angle);
  const knock = { x: player.knock.x + back.x, z: player.knock.z + back.z };
  // What came early is waited for now, so nobody shoots faster by sending shots early.
  return { ...player, tapped: false, cooldown: gun.cooldown + player.cooldown, empowered: 0, limber: 0, knock };
}

const { seconds: LIMBER_SECONDS, damage: LIMBER_DAMAGE } = SKILLS.hybrids.skirmisher;
/** Skirmisher: the first shot after a dodge does more, as a factor of its own beside what a build adds up to. */
const limbered = (gun: Gun, { limber }: Player): Gun => (limber > 0 ? { ...gun, damage: gun.damage * (1 + LIMBER_DAMAGE) } : gun);

/** Seconds a Skirmisher's next shot still does more: full while they dodge, and then running out. A throw waiting behind the dodge says its spring stock has fired already. */
function limberFor({ roll, thrown, queued, limber }: Player, seconds: number, { build }: Pick<Body, "build">): number {
  const isDodging = roll > 0 && !thrown && !queued.some((move) => move.thrown);
  if (isDodging && build.hybrids.includes("skirmisher")) return LIMBER_SECONDS + seconds;
  return Math.max(0, limber - seconds);
}

/** The shot after a perfect dodge does double, and with Sharp shot armor does not stop it. */
function empower(gun: Gun, { empowered }: Player, own: Farm): Gun {
  if (empowered <= 0) return gun;
  return { ...gun, damage: gun.damage * PERFECT.power, poise: (gun.poise ?? 0) * PERFECT.power, ...(bodyIn(own).knacks.sharpShot && { armored: 1 }) };
}

interface Volley {
  readonly farm: Farm;
  readonly player: Player;
  readonly shots: readonly Shot[];
  readonly events: readonly GameEvent[];
}

/** A shot from the weapon in hand, if this seat has it, with ammo. `own` is the farm as the shooter's seat sees it, and so is what comes back. */
function fire(own: Farm, player: Player): Volley | null {
  const { tool: weapon, slot } = player;
  const gun = isWeapon(weapon) ? gunOf(weapon, own) : null;
  if (!isWeapon(weapon) || !gun || ammoFor(weapon, own.byproducts) === 0) return null;
  const byproducts = spendAmmo(weapon, own.byproducts);
  const next = handOver(weapon, byproducts);
  const empty: readonly GameEvent[] = next === weapon ? [] : [{ type: "empty", slot }];
  return {
    farm: byproducts === own.byproducts ? own : { ...own, byproducts },
    player: fired({ ...player, tool: next }, weapon, gun, own),
    shots: shotsFrom(own, player, weapon, limbered(empower(gun, player, own), player)),
    events: [...shotEvents(own, player, weapon), ...empty],
  };
}

/**
 * Tumble load: the weapon in hand is made ready during a dodge with a perfect dodge's doubled shot unspent. Any dodge would make
 * "shoot, dodge, shoot" a reload at will: heavy weapons then fired up to 1.6 times as often, and a tree did 2.5 times the damage.
 * A spring stock's throw is no dodge. The client's own trigger asks this too.
 */
export const loadsInDodge = ({ roll, thrown, empowered }: Pick<Player, "roll" | "thrown" | "empowered">, { knacks }: Pick<Body, "knacks">): boolean =>
  knacks.tumbleLoad && roll > 0 && !thrown && empowered > 0;

export function pullTriggers(world: World, seconds: number): World {
  let { farm } = world;
  const shots: Shot[] = [];
  const events: GameEvent[] = [];
  const players = mapChanged(world.players, (player) => {
    const own = seatFarm(farm, player.slot);
    const body = bodyIn(own);
    // A rounding leftover must not cost a whole tick, or the rhythm would slow down.
    const cooldown = player.cooldown - seconds < READY || loadsInDodge(player, body) ? 0 : player.cooldown - seconds;
    const empowered = Math.max(0, player.empowered - seconds);
    const limber = limberFor(player, seconds, body);
    const weapon = isWeapon(player.tool) ? handOver(player.tool, own.byproducts) : player.tool;
    // The dry click tells the player why the Seed Shooter is suddenly in their hands.
    if (weapon !== player.tool) events.push({ type: "empty", slot: player.slot });
    const isSame = cooldown === player.cooldown && empowered === player.empowered && limber === player.limber && weapon === player.tool;
    const rested = isSame ? player : { ...player, tool: weapon, cooldown, empowered, limber };
    const isShooting = (player.firing || player.tapped) && cooldown === 0 && player.roll === 0 && !isSprung(own, weapon);
    const volley = isShooting ? fire(own, rested) : null;
    if (!volley) return rested;
    if (volley.farm !== own) farm = seatFarm(volley.farm, player.slot);
    shots.push(...volley.shots);
    events.push(...volley.events);
    return volley.player;
  });
  if (players === world.players) return world;
  return { ...world, farm, players, shots: [...world.shots, ...shots], events: [...world.events, ...events] };
}

/** The client fires a spring stock when its own dodge has ended; the server may still be in that dodge's last ticks. */
const isDoneRolling = ({ roll }: Player): boolean => roll === 0 || roll > ROLL.ticks - TIMING.most;

/**
 * The spring stock's shot, fired as its move arrives, along the aim the client fired at. Null if no shot may go off now,
 * and then the move throws nobody. The server never fires this weapon by itself, so each shot is one throw.
 * `world.farm` is the farm as this seat sees it, as it is inside actions.
 */
export function fireSprung(world: World, slot: Slot, angle: number): World | null {
  const player = world.players.find((each) => each.slot === slot);
  const canFire = player !== undefined && isSprung(world.farm, player.tool) && isDoneRolling(player) && player.cooldown <= BLUEPRINT_EFFECTS.springStockEarly;
  const volley = canFire ? fire(world.farm, { ...player, angle }) : null;
  if (!volley) return null;
  const { x, z } = volley.player;
  const thrown: GameEvent = { type: "thrown", slot, x, z, angle, meters: BLUEPRINT_EFFECTS.springStockMeters };
  return {
    ...world,
    farm: volley.farm,
    players: world.players.map((each) => (each.slot === slot ? volley.player : each)),
    shots: [...world.shots, ...volley.shots],
    events: [...world.events, ...volley.events, thrown],
  };
}
