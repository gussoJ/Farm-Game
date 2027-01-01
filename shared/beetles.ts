import { along, angleTo, clampToWorld, type Moved, pushed } from "./enemies";
import { type Box, isInside } from "./movement";
import { routeTo } from "./route";
import { type Beetle, type BeetleAct, distance, type Farm, type Lob, type Player, type Point, type Structure } from "./state";
import { boxOf } from "./structures";
import { choose, type Option, playerOptions } from "./targets";
import { BEETLE, IRONBACK, SLOWED_SPEED, SPITTER, TARGETS } from "./tuning";
import { fenceFor, squareCenter, WORLD_OBSTACLES } from "./world";

/** What a beetle sees this tick. */
interface Scene {
  readonly standing: readonly Player[];
  readonly rivals: readonly (Point & { readonly id: number })[];
}

type ActStep = (moved: Moved, beetle: Beetle, scene: Scene, seconds: number) => Moved;

/** Health of a beetle on `day`: a fifth more at most, over BEETLE.hpDays. Old Ironback is always the same. */
export function beetleHp(day: number, elite = false): number {
  if (elite) return IRONBACK.hp;
  const grown = Math.min(1, Math.max(0, day - BEETLE.fromDay) / BEETLE.hpDays);
  return Math.round(BEETLE.hp * (1 + BEETLE.hpGrowth * grown));
}

/** Meters from its middle at which it is hit and runs into things. */
export const beetleRadius = ({ elite }: Pick<Beetle, "elite">): number => BEETLE.radius * (elite ? IRONBACK.scale : 1);

export function become(beetle: Beetle, act: BeetleAct, changes: Partial<Beetle> = {}): Beetle {
  // The act starts from nothing unless `changes` says how far in it is: Old Ironback's turn is the end of a scrape.
  return { ...beetle, since: 0, ...changes, act };
}

function withBeetle(moved: Moved, next: Beetle): Moved {
  return { ...moved, farm: { ...moved.farm, beetles: moved.farm.beetles.map((each) => (each.id === next.id ? next : each)) } };
}

const isOver = (beetle: Beetle, seconds: number) => beetle.since >= seconds - 1e-9;

/** What it is after: a target to charge at and march to. */
interface Goal {
  readonly at: Point;
  readonly structure?: Structure;
}

/** Walls and turrets by their worth to a beetle, and players, the one who shot it worth more. */
function goalOf(farm: Farm, beetle: Beetle, { standing, rivals }: Scene): Goal | undefined {
  const built = farm.structures.flatMap((structure): Option<Goal>[] => {
    const weight = structure.kind === "wall" ? TARGETS.beetle.wall : structure.kind === "turret" ? TARGETS.beetle.turret : 0;
    return weight > 0 ? [{ at: squareCenter(structure.square), weight, what: { at: squareCenter(structure.square), structure } }] : [];
  });
  const players = playerOptions(farm, TARGETS.beetle, beetle, standing).map((option) => ({ ...option, what: { at: option.at } }));
  return choose(beetle, [...built, ...players], rivals.filter(({ id }) => id !== beetle.id));
}

function startScrape(moved: Moved, beetle: Beetle, angle: number): Moved {
  const events = [...moved.events, { type: "scraped", id: beetle.id, angle, x: beetle.x, z: beetle.z } as const];
  return withBeetle({ ...moved, events }, become(beetle, "scrape", { angle, crowded: 0 }));
}

function startRaise(moved: Moved, beetle: Beetle): Moved {
  const events = [...moved.events, { type: "raised", id: beetle.id, x: beetle.x, z: beetle.z } as const];
  return withBeetle({ ...moved, events }, become(beetle, "raise", { crowded: 0 }));
}

/** Seconds someone has stood within slam reach, counted on, or back to nothing when nobody is. */
function crowdedFor(beetle: Beetle, standing: readonly Player[], seconds: number): number {
  return standing.some((player) => distance(player, beetle) <= BEETLE.slamReach) ? beetle.crowded + seconds : 0;
}

/** Old Ironback digs in now and then when someone is near enough to be worth the clods. */
function isTimeToDig(beetle: Beetle, standing: readonly Player[]): boolean {
  return beetle.elite && beetle.since >= IRONBACK.digRest && standing.some((player) => distance(player, beetle) <= IRONBACK.clodMeters * 2);
}

const march: ActStep = (moved, beetle, scene, seconds) => {
  const crowded = crowdedFor(beetle, scene.standing, seconds);
  if (crowded >= BEETLE.crowdSeconds) return startRaise(moved, beetle);
  if (isTimeToDig(beetle, scene.standing)) return withBeetle(moved, become(beetle, "dig", { crowded: 0 }));
  const goal = goalOf(moved.farm, beetle, scene);
  if (!goal) return withBeetle(moved, { ...beetle, crowded });
  const gap = distance(beetle, goal.at);
  const isRested = beetle.since >= BEETLE.chargeRest;
  if (isRested && gap <= BEETLE.chargeTo && (gap >= BEETLE.chargeFrom || goal.structure)) return startScrape(moved, beetle, angleTo(beetle, goal.at));
  const speed = BEETLE.speed * (beetle.slowed > 0 ? SLOWED_SPEED : 1);
  const next = routeTo(beetle, goal.at, moved.farm.land).next;
  const ahead = along(beetle, angleTo(beetle, next), Math.min(speed * seconds, distance(beetle, next)));
  // It walks the slugs' routes and moves as they do; its full size counts only when charging.
  const spot = pushed(moved.farm, beetle, ahead);
  return withBeetle(moved, { ...beetle, ...spot, angle: angleTo(beetle, next), crowded });
};

/** Lowers its horn and scrapes, turning to follow its target until the aim is fixed. */
const scrape: ActStep = (moved, beetle, scene) => {
  if (isOver(beetle, BEETLE.scrapeSeconds)) return withBeetle(moved, become(beetle, "charge", { charges: beetle.charges + 1 }));
  if (beetle.since >= BEETLE.lockSeconds) return withBeetle(moved, beetle);
  const goal = goalOf(moved.farm, beetle, scene);
  return withBeetle(moved, goal ? { ...beetle, angle: angleTo(beetle, goal.at) } : beetle);
};

/** What a charge runs into: the fence, a rock or tree, a wall or a turret. */
interface Solid {
  readonly box: Box;
  readonly structure?: Structure;
}

function solidAt(farm: Farm, spot: Point, radius: number): Solid | undefined {
  const built = farm.structures.flatMap((structure): Solid[] => (structure.kind === "sprinkler" ? [] : [{ box: boxOf(structure), structure }]));
  const fixed = [...WORLD_OBSTACLES, ...fenceFor(farm.land)].map((box): Solid => ({ box }));
  const clamped = clampToWorld(spot);
  if (clamped.x !== spot.x || clamped.z !== spot.z) return { box: { x: spot.x, z: spot.z, halfWidth: 0, halfDepth: 0 } };
  return [...built, ...fixed].find(({ box }) => isInside(spot, box, radius));
}

/** A wall loses health; a turret is knocked out of action for a while. */
function rammed(farm: Farm, structure: Structure | undefined): Farm {
  if (!structure) return farm;
  const hit: Structure | null =
    structure.kind === "wall" ? (structure.hp > BEETLE.wallDamage ? { ...structure, hp: structure.hp - BEETLE.wallDamage } : null) : { ...structure, cooldown: Math.max(structure.cooldown, SPITTER.jamSeconds) };
  return { ...farm, structures: farm.structures.flatMap((each) => (each !== structure ? [each] : hit ? [hit] : [])) };
}

/** Ran into something: it turns over, unless it is Old Ironback with charges left, which turns to charge again. */
function crash(moved: Moved, beetle: Beetle, solid: Solid): Moved {
  const flips = !beetle.elite || beetle.charges >= IRONBACK.charges;
  const broke = solid.structure?.kind === "wall" && solid.structure.hp <= BEETLE.wallDamage ? [{ type: "broken", square: solid.structure.square } as const] : [];
  // A turret's wait is not sent, so a screen learns from this alone that one stands stopped.
  const stopped = solid.structure?.kind === "turret" ? [{ type: "jammed", turret: solid.structure.id } as const] : [];
  const events = [...moved.events, { type: "crashed", id: beetle.id, flipped: flips, x: beetle.x, z: beetle.z } as const, ...broke, ...stopped];
  const farm = rammed(moved.farm, solid.structure);
  return withBeetle({ ...moved, farm, events }, flips ? become(beetle, "flipped", { charges: 0 }) : become(beetle, "scrape", { angle: beetle.angle + Math.PI }));
}

/** The end of a charge that hit nothing: march on, or for Old Ironback the next charge, or rolling over after the last. */
function chargeEnds(moved: Moved, beetle: Beetle): Moved {
  if (!beetle.elite) return withBeetle(moved, become(beetle, "march", { charges: 0 }));
  if (beetle.charges >= IRONBACK.charges) return withBeetle(moved, become(beetle, "flipped", { charges: 0 }));
  return withBeetle(moved, become(beetle, "scrape", { since: BEETLE.scrapeSeconds - IRONBACK.turnSeconds }));
}

/** Straight on at speed. Whoever it passes is hurt and thrown. */
const charge: ActStep = (moved, beetle, _scene, seconds) => {
  if (beetle.since * BEETLE.chargeSpeed > BEETLE.chargeMeters + 1e-9) return chargeEnds(moved, beetle);
  const ahead = along(beetle, beetle.angle, BEETLE.chargeSpeed * seconds);
  const solid = solidAt(moved.farm, ahead, beetleRadius(beetle));
  if (solid) return crash(moved, beetle, solid);
  const hazard = { ...ahead, radius: beetleRadius(beetle), damage: BEETLE.chargeDamage, by: beetle.id, angle: beetle.angle, throws: BEETLE.chargeKnock, aside: true };
  return withBeetle({ ...moved, hazards: [...moved.hazards, hazard] }, { ...beetle, ...ahead });
};

/** The shell comes down in a ring around it. */
const raise: ActStep = (moved, beetle) => {
  if (!isOver(beetle, BEETLE.raiseSeconds)) return withBeetle(moved, beetle);
  const ring = { x: beetle.x, z: beetle.z, radius: BEETLE.slamRadius, damage: BEETLE.slamDamage, by: beetle.id, angle: beetle.angle, outward: true };
  const events = [...moved.events, { type: "slammed", id: beetle.id, x: beetle.x, z: beetle.z } as const];
  return withBeetle({ ...moved, events, hazards: [...moved.hazards, ring] }, become(beetle, "open"));
};

/** Old Ironback throws clods in a ring of five, with gaps to walk through. */
const dig: ActStep = (moved, beetle) => {
  if (!isOver(beetle, IRONBACK.digSeconds)) return withBeetle(moved, beetle);
  const lobs = Array.from({ length: IRONBACK.clods }, (_, index): Lob => {
    const to = along(beetle, beetle.angle + (index * 2 * Math.PI) / IRONBACK.clods, IRONBACK.clodMeters);
    return { id: moved.farm.nextId + index, kind: "clod", from: { x: beetle.x, z: beetle.z }, to, since: 0, seconds: IRONBACK.clodSeconds, by: beetle.id };
  });
  const farm = { ...moved.farm, lobs: [...moved.farm.lobs, ...lobs], nextId: moved.farm.nextId + lobs.length };
  return withBeetle({ ...moved, farm }, become(beetle, "march"));
};

/** Stays put for a while, then marches on. */
const still = (seconds: number): ActStep => (moved, beetle) => withBeetle(moved, isOver(beetle, seconds) ? become(beetle, "march") : beetle);

const ACTS: Readonly<Record<BeetleAct, ActStep>> = {
  march,
  scrape,
  charge,
  flipped: still(BEETLE.flippedSeconds),
  raise,
  slam: still(0),
  open: still(BEETLE.openSeconds),
  hurt: still(BEETLE.hurtSeconds),
  dig,
};

export function stepBeetles(moved: Moved, players: readonly Player[], seconds: number): Moved {
  const { slugs, beetles, spitters } = moved.farm;
  const rivals = [...slugs.filter(({ full }) => !full), ...beetles, ...spitters].map(({ id, x, z }) => ({ id, x, z }));
  const scene = { standing: players.filter((player) => player.hp > 0), rivals };
  return beetles.reduce<Moved>((next, before) => {
    // Staggered, it sways where it is; hits.ts counts the stagger down.
    if ((before.staggered ?? 0) > 0) return next;
    const beetle = { ...before, since: before.since + seconds, slowed: Math.max(0, before.slowed - seconds) };
    return ACTS[beetle.act](next, beetle, scene, seconds);
  }, moved);
}
