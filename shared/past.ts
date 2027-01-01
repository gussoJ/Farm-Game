import { isUp } from "./moles";
import { isSafe, rolledMeters, rollStage } from "./movement";
import type { Body } from "./skills";
import { bodyOfSeat, distance, type Farm, type GameEvent, type Hazard, mapChanged, type Moment, type Player, type Point, type Seen, type Slot, type Struck, type World } from "./state";
import { HIT, LAG, PERFECT, PLAYER_RADIUS, SKILLS, TICK_HZ } from "./tuning";

/**
 * Players see enemies a moment late. So a player's shots are judged against where enemies were on that player's screen,
 * and an enemy's attack is judged against the player that much later, so a dodge that was in time on their screen counts.
 */

/** Which moment of `past` a player's screen shows now. */
export function lagTicks({ lag }: Pick<Player, "lag">): number {
  return Math.min(LAG.most, Math.max(0, Math.ceil(lag - 1e-9)));
}

function placesOf({ slugs, crows, beetles, spitters, moles, harvesters }: Farm): Moment["enemies"] {
  return [...slugs, ...crows, ...beetles, ...spitters, ...harvesters]
    .map(({ id, x, z }): Seen => ({ id, x, z }))
    .concat(moles.map((mole) => ({ id: mole.id, x: mole.x, z: mole.z, ...(!isUp(mole) && { under: true }) })));
}

/** Where `slot` sees each enemy right now. Enemies without a past are where they are. */
export function enemiesSeenBy(world: World, slot: Slot | null): ReadonlyMap<number, Seen> {
  const player = world.players.find((each) => each.slot === slot);
  const moment = player && world.past?.[lagTicks(player)];
  return new Map((moment?.enemies ?? placesOf(world.farm)).map((each) => [each.id, each]));
}

/** Takes a measurement of how late a player sees things. `tick` is the step this message will be applied in. */
export function noteSeen(world: World, slot: Slot, seen: number | undefined, tick: number): World {
  if (seen === undefined) return world;
  const sample = Math.min(LAG.most, Math.max(0, tick - seen));
  const players = mapChanged(world.players, (player) => {
    if (player.slot !== slot) return player;
    // Jitter makes single measurements too low, so a large one is believed at once and forgotten slowly.
    const lagWanted = sample >= player.lagWanted ? sample : player.lagWanted - LAG.forget * (player.lagWanted - sample);
    return lagWanted === player.lagWanted ? player : { ...player, lagWanted };
  });
  return players === world.players ? world : { ...world, players };
}

/** The way a blow travels: along its angle, or for a ring straight out from its middle. */
const wayOf = (player: Point, hazard: Hazard): number => (hazard.outward ? Math.atan2(player.z - hazard.z, player.x - hazard.x) : hazard.angle);

/** A player hit by this, with `hp` left. */
function hurt(player: Player, hazard: Hazard, hp: number, { thrown }: Body): Player {
  const side = Math.sign(Math.cos(hazard.angle) * (player.z - hazard.z) - Math.sin(hazard.angle) * (player.x - hazard.x)) || 1;
  const angle = hazard.aside ? hazard.angle + (side * Math.PI) / 2 : wayOf(player, hazard);
  const meters = (hazard.throws ?? HIT.knock) * thrown;
  const knock = { x: Math.cos(angle) * meters, z: Math.sin(angle) * meters };
  const hurtPlayer = { ...player, hp, knock, safe: HIT.safeTicks };
  return hp > 0 ? hurtPlayer : { ...hurtPlayer, firing: false, tapped: false, reviving: false, chopping: null, repairing: null };
}

/**
 * A dodge begun at most PERFECT.before before a hit it escaped, as the player saw it, is perfect: stamina back and a
 * stronger next shot. Once per dodge, since the stronger shot is still waiting.
 */
function dodged(player: Player, { stamina, empowered }: Body): Player | null {
  // A throw is free and safe for as long as a dodge, so it earns no bonus.
  const isPerfect = !player.thrown && player.hp > 0 && player.safe === 0 && player.roll > 0 && rollStage(player) / TICK_HZ <= PERFECT.before;
  if (!isPerfect || player.empowered > 0 || !isSafe(player)) return null;
  return { ...player, stamina: Math.min(stamina, player.stamina + PERFECT.stamina), empowered };
}

/**
 * Call once every tick of the night, after enemies have moved, with the places that hurt in this tick (often none).
 * Remembers the tick, and hurts each player with the hazards of the tick their screen shows now.
 */
export function hurtPlayers(world: World, hazards: readonly Hazard[]): World {
  const past = [{ enemies: placesOf(world.farm), hazards }, ...(world.past ?? [])].slice(0, LAG.most + 1);
  const events: GameEvent[] = [];
  const struck: Struck[] = [];
  let { stood } = world.farm;
  const players = mapChanged(world.players, (player) => {
    const now = past[lagTicks(player)]?.hazards ?? [];
    // An attack is over once its enemy hurts nothing for a tick, so that enemy's next one can hit again.
    const before = (world.struck ?? []).filter(({ slot, by }) => slot === player.slot && now.some((each) => each.by === by));
    struck.push(...before);
    const seen = now.filter(({ by }) => !before.some((each) => each.by === by));
    const body = bodyOfSeat(world.farm, player.slot);
    // A dodge carries the player away, so whether it escaped something counts from where it began.
    const rolled = rolledMeters(player, body);
    if (isSafe(player) && seen.some((each) => distance(each, player) <= each.radius + PLAYER_RADIUS + rolled)) {
      const perfect = dodged(player, body);
      if (perfect) events.push({ type: "perfectDodge", slot: player.slot });
      return perfect ?? player;
    }
    const hazard = seen.find((each) => distance(each, player) <= each.radius + PLAYER_RADIUS);
    if (!hazard || isSafe(player)) return player;
    const { slot, x, z } = player;
    const left = Math.max(0, player.hp - hazard.damage);
    const stands = left === 0 && body.knacks.lastStand && !stood.includes(slot);
    if (stands) stood = [...stood, slot];
    const after = hurt(player, hazard, stands ? SKILLS.knacks.lastStand.hp : left, body);
    struck.push({ slot, by: hazard.by });
    events.push({ type: "hurt", slot, by: hazard.by, damage: hazard.damage, angle: wayOf(player, hazard), ...(stands && { stood: true }), x, z });
    if (after.hp === 0) events.push({ type: "downed", slot });
    return after;
  });
  const farm = stood === world.farm.stood ? world.farm : { ...world.farm, stood };
  return { ...world, farm, past, struck, players, events: events.length > 0 ? [...world.events, ...events] : world.events };
}
