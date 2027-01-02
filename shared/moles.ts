// The mole: comes up inside the fence, blinks, bites and goes under again (docs/PHASE8.md, section 2).
import { along, angleTo, loseCrop, type Moved, moveToward, type StepPests } from "./enemies";
import { tileCenter } from "./field";
import { edibleTiles } from "./soil";
import { distance, type Farm, type GameEvent, type Mole, type MoleAct, type MoleGoal, nearest, type Point, type Seen, type Structure } from "./state";
import { choose, type Option } from "./targets";
import { MOLE, MOST_MOLES, SLOWED_SPEED, SPITTER, TARGETS } from "./tuning";
import { squareCenter } from "./world";

/** Under ground it is a mound: no shot, trap, turret or boot reaches it. */
export const isUp = ({ act }: Pick<Mole, "act">): boolean => act !== "tunnel" && act !== "dive";

/** One more mole, unless the farm has its most already. The one kept away does not come at all; the wave counts it as come. */
export function spawnMole(farm: Farm, at: Point): Farm {
  if (farm.moles.length >= MOST_MOLES) return farm;
  const mole: Mole = { ...at, id: farm.nextId, hp: MOLE.hp, maxHp: MOLE.hp, act: "tunnel", since: 0, angle: angleTo(at, { x: 0, z: 0 }), slowed: 0, bites: 0, goal: null };
  return { ...farm, nextId: farm.nextId + 1, moles: [...farm.moles, mole] };
}

/** The mole this player stands on: one that was under the ground on their screen, though it may have come up since. */
export function moundUnder({ moles }: Pick<Farm, "moles">, seen: ReadonlyMap<number, Seen>, player: Point): Mole | undefined {
  const under = moles.flatMap((mole) => {
    const spot = seen.get(mole.id);
    return spot?.under && distance(spot, player) <= MOLE.stompReach && (mole.staggered ?? 0) === 0 ? [{ x: spot.x, z: spot.z, mole }] : [];
  });
  return nearest(player, under)?.mole;
}

const become = (mole: Mole, act: MoleAct, changes: Partial<Mole> = {}): Mole => ({ ...mole, ...changes, act, since: 0 });
const isOver = (mole: Mole, seconds: number): boolean => mole.since >= seconds - 1e-9;

/** The farm's moles with this one as it is now, or gone, and what to say of it. */
function withMole({ farm, events, hazards }: Moved, { id }: Mole, next: Mole | null, ...said: readonly GameEvent[]): Moved {
  const moles = farm.moles.flatMap((each) => (each.id !== id ? [each] : next ? [next] : []));
  return { farm: { ...farm, moles }, events: said.length > 0 ? [...events, ...said] : events, hazards };
}

const isSame = (one: MoleGoal, other: MoleGoal | null): boolean => other !== null && ("tile" in one ? "tile" in other && one.tile === other.tile : "structure" in other && one.structure === other.structure);
const builtAt = ({ structures }: Farm, id: number): Structure | undefined => structures.find((each) => each.id === id);

/** What it digs for next: by its row of the table, not what another mole is after and some way off, while there is such a thing. */
function goalFor(farm: Farm, mole: Mole): MoleGoal | undefined {
  const others = farm.moles.filter(({ id }) => id !== mole.id);
  const crops = edibleTiles(farm).map(({ x, z, tile }): Option<MoleGoal> => ({ at: { x, z }, weight: TARGETS.mole.crop, what: { tile } }));
  const built = farm.structures.flatMap(({ kind, id, square }): Option<MoleGoal>[] =>
    kind === "wall" || kind === "turret" ? [{ at: squareCenter(square), weight: TARGETS.mole[kind], what: { structure: id } }] : [],
  );
  const all = [...crops, ...built];
  const spare = all.filter(({ what }) => !others.some(({ goal }) => isSame(what, goal)));
  const free = spare.length > 0 ? spare : all;
  const far = free.filter(({ at }) => distance(at, mole) >= MOLE.nextMeters);
  return choose(mole, far.length > 0 ? far : free, others);
}

/**
 * Where it comes up for its goal, or null with that gone. At a crop, on the side of the camera, so neither the plant nor the ring
 * over it hides its blinking; at a wall or a turret on the side of the farm, since it is inside that it comes up.
 */
function holeFor(farm: Farm, goal: MoleGoal): { readonly hole: Point; readonly at: Point } | null {
  if ("tile" in goal) {
    const at = tileCenter(goal.tile);
    return farm.tiles[goal.tile]?.crop ? { hole: { x: at.x, z: at.z + MOLE.beside }, at } : null;
  }
  const built = builtAt(farm, goal.structure);
  if (!built) return null;
  const at = squareCenter(built.square);
  return { hole: along(at, angleTo(at, { x: 0, z: 0 }), MOLE.beside * 2), at };
}

/** A wall loses health; a turret stands stopped for a while. */
function gnaw(moved: Moved, structure: Structure): Moved {
  const { farm } = moved;
  const isWall = structure.kind === "wall";
  const left: Structure = isWall ? { ...structure, hp: structure.hp - MOLE.wallDamage } : { ...structure, cooldown: Math.max(structure.cooldown, SPITTER.jamSeconds) };
  const isBroken = isWall && left.hp <= 0;
  const structures = farm.structures.flatMap((each) => (each !== structure ? [each] : isBroken ? [] : [left]));
  const said: readonly GameEvent[] = isBroken ? [{ type: "broken", square: structure.square }] : isWall ? [] : [{ type: "jammed", turret: structure.id }];
  return { ...moved, farm: { ...farm, structures }, events: [...moved.events, ...said] };
}

type ActStep = (moved: Moved, mole: Mole, seconds: number) => Moved;

const tunnel: ActStep = (moved, mole, seconds) => {
  const { farm } = moved;
  const goal = mole.goal && holeFor(farm, mole.goal) ? mole.goal : goalFor(farm, mole);
  const spot = goal && holeFor(farm, goal);
  // Nothing left to dig for.
  if (!goal || !spot) return withMole(moved, mole, null);
  const { x, z } = moveToward(mole, spot.hole, MOLE.speed * (mole.slowed > 0 ? SLOWED_SPEED : 1) * seconds);
  const isThere = distance({ x, z }, spot.hole) <= 0.01;
  if (isThere) return withMole(moved, mole, become(mole, "rise", { x, z, goal, angle: angleTo(spot.hole, spot.at) }), { type: "surfaced", id: mole.id, x, z });
  return withMole(moved, mole, { ...mole, x, z, goal, angle: angleTo(mole, spot.hole) });
};

const goUnder = (moved: Moved, mole: Mole): Moved => withMole(moved, mole, become(mole, "dive", { goal: null }), { type: "burrowed", id: mole.id, x: mole.x, z: mole.z });

/** The crop is gone, or the wall or turret has its bite. With neither there any more, it goes under hungry. */
function bite(moved: Moved, mole: Mole): Moved {
  const { goal, id, x, z } = mole;
  if (!goal || !holeFor(moved.farm, goal)) return goUnder(moved, mole);
  const fed = withMole(moved, mole, become(mole, "bite", { bites: mole.bites + 1 }), { type: "gnawed", id, x, z });
  if ("tile" in goal) return loseCrop(fed, goal.tile);
  const built = builtAt(fed.farm, goal.structure);
  return built ? gnaw(fed, built) : fed;
}

/** Stays as it is for a while, then `next`. */
const after = (seconds: number, next: (moved: Moved, mole: Mole) => Moved): ActStep => (moved, mole) => (isOver(mole, seconds) ? next(moved, mole) : withMole(moved, mole, mole));

const ACTS: Readonly<Record<MoleAct, ActStep>> = {
  tunnel,
  rise: after(MOLE.riseSeconds, (moved, mole) => withMole(moved, mole, become(mole, "blink"))),
  blink: after(MOLE.blinkSeconds, bite),
  bite: after(MOLE.biteSeconds, goUnder),
  hurt: after(MOLE.hurtSeconds, goUnder),
  dive: after(MOLE.diveSeconds, (moved, mole) => withMole(moved, mole, mole.bites >= MOLE.bites ? null : become(mole, "tunnel"))),
};

export const stepMoles: StepPests = (moved, _players, seconds) =>
  moved.farm.moles.reduce<Moved>((next, before) => {
    // Staggered, it sways where it is; hits.ts counts the stagger down.
    if ((before.staggered ?? 0) > 0) return next;
    const mole = { ...before, since: before.since + seconds, slowed: Math.max(0, before.slowed - seconds) };
    return ACTS[mole.act](next, mole, seconds);
  }, moved);
