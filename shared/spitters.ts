import { along, angleTo, type Moved, moveToward, pushed } from "./enemies";
import { routeTo } from "./route";
import { distance, type Farm, type Lob, nearest, type Player, type Point, type Spitter, type SpitterAct, type Structure } from "./state";
import { choose, playerOptions } from "./targets";
import { FARM_HALF_SIZE, SLOWED_SPEED, SPITTER, TARGETS } from "./tuning";
import { squareCenter } from "./world";

/** What a spitter sees this tick. */
interface Scene {
  readonly standing: readonly Player[];
  readonly rivals: readonly (Point & { readonly id: number })[];
}

type ActStep = (moved: Moved, spitter: Spitter, scene: Scene, seconds: number) => Moved;

/** Seconds the spit itself lasts on screen, before it creeps on. */
const SPIT_SHOWN = 0.3;

function become(spitter: Spitter, act: SpitterAct, changes: Partial<Spitter> = {}): Spitter {
  // The act starts from nothing unless `changes` says how far in it is: back from a hurt it is rested already.
  return { ...spitter, since: 0, ...changes, act };
}

function withSpitter(moved: Moved, next: Spitter): Moved {
  return { ...moved, farm: { ...moved.farm, spitters: moved.farm.spitters.map((each) => (each.id === next.id ? next : each)) } };
}

const isOver = (spitter: Spitter, seconds: number) => spitter.since >= seconds - 1e-9;
const speedOf = (spitter: Spitter, speed: number) => speed * (spitter.slowed > 0 ? SLOWED_SPEED : 1);

/** The player it keeps its eye on: by its table, the one who shot it higher, shared with the others. */
function preyOf(farm: Farm, spitter: Spitter, { standing, rivals }: Scene): Player | undefined {
  const near = standing.filter((player) => distance(player, spitter) <= SPITTER.sight);
  return choose(spitter, playerOptions(farm, TARGETS.spitter, spitter, near), rivals.filter(({ id }) => id !== spitter.id));
}

/** With no player near, the nearest turret. */
function turretOf(farm: Farm, spitter: Spitter): (Point & { readonly turret: Structure }) | undefined {
  const turrets = farm.structures.filter(({ kind }) => kind === "turret").map((turret) => ({ ...squareCenter(turret.square), turret }));
  return nearest(spitter, turrets);
}

function startSwell(moved: Moved, spitter: Spitter, angle: number): Moved {
  const events = [...moved.events, { type: "swelled", id: spitter.id, x: spitter.x, z: spitter.z } as const];
  return withSpitter({ ...moved, events }, become(spitter, "swell", { angle }));
}

/** Away from `from`, slower than a player walks, sliding along whatever is in the way. */
function backOff(moved: Moved, spitter: Spitter, from: Point, seconds: number): Moved {
  const angle = angleTo(from, spitter);
  const { x, z } = pushed(moved.farm, spitter, along(spitter, angle, speedOf(spitter, SPITTER.backSpeed) * seconds));
  const next = spitter.act === "back" ? spitter : become(spitter, "back");
  return withSpitter(moved, { ...next, x, z, angle: angle + Math.PI });
}

function creepTo(moved: Moved, spitter: Spitter, goal: Point, seconds: number): Moved {
  const next = routeTo(spitter, goal).next;
  const { x, z } = pushed(moved.farm, spitter, moveToward(spitter, next, speedOf(spitter, SPITTER.speed) * seconds));
  const creeping = spitter.act === "creep" ? spitter : become(spitter, "creep", { since: SPITTER.spitRest });
  return withSpitter(moved, { ...creeping, x, z, angle: angleTo(spitter, next) });
}

const isOutside = ({ x, z }: Point): boolean => Math.max(Math.abs(x), Math.abs(z)) > FARM_HALF_SIZE;

/** Keeps between SPITTER.nearest and SPITTER.farthest from its prey, and spits when rested. Else it goes for turrets. */
const creep: ActStep = (moved, spitter, scene, seconds) => {
  const prey = preyOf(moved.farm, spitter, scene);
  const isRested = spitter.since >= SPITTER.spitRest;
  if (prey) {
    const gap = distance(prey, spitter);
    // Outside the fence it comes in first, so it never spits from the dark beyond the farm.
    if (isOutside(spitter)) return creepTo(moved, spitter, prey, seconds);
    if (gap < SPITTER.nearest) return backOff(moved, spitter, prey, seconds);
    if (isRested && gap <= SPITTER.spitRange) return startSwell(moved, spitter, angleTo(spitter, prey));
    const turret = gap > SPITTER.turretSight ? turretOf(moved.farm, spitter) : undefined;
    if (turret && isRested && distance(turret, spitter) <= SPITTER.spitRange) return startSwell(moved, spitter, angleTo(spitter, turret));
    return gap > SPITTER.farthest ? creepTo(moved, spitter, prey, seconds) : withSpitter(moved, spitter);
  }
  const turret = turretOf(moved.farm, spitter);
  // Nobody in sight and nothing to jam: it goes looking, or it would hold up the waves and the dawn from the trees.
  const goal = turret ?? nearest(spitter, scene.standing);
  if (!goal) return withSpitter(moved, spitter);
  if (!turret || distance(turret, spitter) > SPITTER.spitRange) return creepTo(moved, spitter, goal, seconds);
  return isRested ? startSwell(moved, spitter, angleTo(spitter, turret)) : withSpitter(moved, spitter);
};

/** Where its prey will be when the glob comes down, or the turret it aims at. */
function aimOf(farm: Farm, spitter: Spitter, scene: Scene): Point | undefined {
  const prey = preyOf(farm, spitter, scene);
  // A prey too far to reach means it swelled at a turret.
  if (!prey || distance(prey, spitter) > SPITTER.turretSight) return turretOf(farm, spitter);
  const ahead = SPITTER.flightSeconds * SPITTER.leadShare;
  return { x: prey.x + prey.velocity.x * ahead, z: prey.z + prey.velocity.z * ahead };
}

/** Its throat swells; then the glob flies in an arc to where its prey will be. */
const swell: ActStep = (moved, spitter, scene) => {
  if (!isOver(spitter, SPITTER.swellSeconds)) return withSpitter(moved, spitter);
  const aim = aimOf(moved.farm, spitter, scene);
  if (!aim) return withSpitter(moved, become(spitter, "creep"));
  const to = moveToward(spitter, aim, SPITTER.spitRange);
  const glob: Lob = { id: moved.farm.nextId, kind: "glob", from: { x: spitter.x, z: spitter.z }, to, since: 0, seconds: SPITTER.flightSeconds, by: spitter.id };
  const farm = { ...moved.farm, lobs: [...moved.farm.lobs, glob], nextId: moved.farm.nextId + 1 };
  return withSpitter({ ...moved, farm }, become(spitter, "spit", { angle: angleTo(spitter, to) }));
};

const ACTS: Readonly<Record<SpitterAct, ActStep>> = {
  creep,
  back: (moved, spitter, scene, seconds) => creep(moved, spitter, scene, seconds),
  swell,
  spit: (moved, spitter) => withSpitter(moved, isOver(spitter, SPIT_SHOWN) ? become(spitter, "creep") : spitter),
  hurt: (moved, spitter) => withSpitter(moved, isOver(spitter, SPITTER.hurtSeconds) ? become(spitter, "creep", { since: SPITTER.spitRest }) : spitter),
};

export function stepSpitters(moved: Moved, players: readonly Player[], seconds: number): Moved {
  const { slugs, beetles, spitters } = moved.farm;
  const rivals = [...slugs.filter(({ full }) => !full), ...beetles, ...spitters].map(({ id, x, z }) => ({ id, x, z }));
  const scene = { standing: players.filter((player) => player.hp > 0), rivals };
  return spitters.reduce<Moved>((next, before) => {
    // Staggered, it sways where it is; hits.ts counts the stagger down.
    if ((before.staggered ?? 0) > 0) return next;
    const spitter = { ...before, since: before.since + seconds, slowed: Math.max(0, before.slowed - seconds) };
    return ACTS[spitter.act](next, spitter, scene, seconds);
  }, moved);
}
