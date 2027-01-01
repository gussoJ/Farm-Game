// What the player does at dusk and at night: walls at the ways in, then the most urgent enemy.
import type { View } from "../../shared/snapshot";
import { isInside } from "../../shared/movement";
import { isUp } from "../../shared/moles";
import { distance, type EnemyKind, type MoveInput, nearest, type Player, type Point, type Weapon } from "../../shared/state";
import { solidsOf } from "../../shared/structures";
import { ammoFor, flightDistance, gunOf } from "../../shared/weapons";
import { clampToOpen, entranceById, isBuildableGround, isOpen, squareAt, squareCenter, type EntranceId } from "../../shared/world";
import { BEETLE, BUILD_CLEARANCE, BUILD_REACH, FINISH, PLAYER_RADIUS, MOLE, REVIVE_REACH, REVIVE_SECONDS, SLUG, WOBBLER } from "../../shared/tuning";
import { type Attack, wayOutOf } from "./danger";
import type { Job } from "./day";

/** How far inside a way in the player waits, and builds, in meters. */
const INSIDE = 3.5;
/** Walls put at one way in. */
const WALLS_PER_WAY = 3;
/** A mound on the farm this close is worth walking to, for the boot, in meters. */
const MOUND_NEAR = 5;
/** Enemies this close together are a crowd for the mortar, in meters. */
const CROWD = 2.5;
const KEEP_OUT = 0.6;
/** Whoever carries the Pink Wobbler swings it at what is closer than this, in meters: a step away from its reach. */
const SWING_FROM = WOBBLER.reach + 1;
/** A player who keeps moving backs off from a hunter closer than this, in meters: where a slug rears up for a lunge. */
const KEEP_AWAY = SLUG.reach;
/** How far ahead it looks for something in its way, in meters. */
const LOOK_AHEAD = 0.8;
/** How far from its square the player stands to build something, in meters: in reach with half a meter to spare, and off the square it would block. */
export const BUILD_FROM = 2;

/** What the player needs to know of any enemy to choose one. */
interface Enemy extends Point {
  readonly kind: EnemyKind;
  readonly id: number;
  readonly act: string;
  readonly foe: number | null;
  readonly staggered?: number;
  readonly bloated?: boolean;
}

const INWARD: Readonly<Record<string, Point>> = { west: { x: 1, z: 0 }, east: { x: -1, z: 0 }, north: { x: 0, z: 1 }, south: { x: 0, z: -1 } };

/** A spot `inside` meters in from a way in, moved `across` meters along the fence. */
export function insideOf(id: EntranceId, inside = INSIDE, across = 0): Point {
  const way = entranceById(id);
  const step = INWARD[way.side] ?? { x: 0, z: 0 };
  return { x: way.x + step.x * inside + step.z * across, z: way.z + step.z * inside + step.x * across };
}

/** Free squares just inside a way in, nearest the gap first. */
export function wallSquares(view: View, id: EntranceId): readonly number[] {
  const spots = [1.4, 2.8].flatMap((inside) => [0, -1.4, 1.4].map((across) => insideOf(id, inside, across)));
  const squares = spots.map(squareAt).filter((square): square is number => square !== null);
  const taken = new Set(view.structures.map(({ square }) => square));
  return [...new Set(squares)].filter((square) => !taken.has(square) && isBuildableGround(square, false, BUILD_CLEARANCE)).slice(0, WALLS_PER_WAY);
}

/** At dusk: walls at the ways in tonight's first wave was named for, then wait at the first of them. */
export function duskJob(view: View, me: Player, wallsDone: (id: EntranceId) => boolean): Job | null {
  const ways = view.night?.from ?? [];
  const way = ways.find((id) => !wallsDone(id) && view.walls > 0 && wallSquares(view, id).length > 0);
  if (way) {
    const square = wallSquares(view, way)[0];
    if (square === undefined) return null;
    const spot = squareCenter(square);
    const step = INWARD[entranceById(way).side] ?? { x: 0, z: 0 };
    return {
      key: `wall ${way} ${square}`,
      to: { x: spot.x + step.x * BUILD_FROM, z: spot.z + step.z * BUILD_FROM },
      near: BUILD_REACH - BUILD_FROM - 0.5,
      act: async (hands) => {
        if (await hands.take("wall", "build")) await hands.click(spot);
      },
    };
  }
  const first = ways[0];
  return first && distance(me, insideOf(first)) > 1.5 ? { key: `wait ${first}`, to: insideOf(first), near: 1, act: async () => {} } : null;
}

function enemiesOf(view: View): readonly Enemy[] {
  return [
    ...view.slugs.filter(({ full }) => !full).map((each) => ({ ...each, kind: "slug" as const })),
    ...view.crows.filter(({ full, loot }) => !full || loot !== null).map((each) => ({ ...each, kind: "crow" as const, foe: null })),
    ...view.beetles.map((each) => ({ ...each, kind: "beetle" as const })),
    ...view.spitters.map((each) => ({ ...each, kind: "spitter" as const })),
    ...view.moles.filter(isUp).map((each) => ({ ...each, kind: "mole" as const, foe: null })),
    ...view.harvesters.map((each) => ({ ...each, kind: "harvester" as const, foe: null })),
  ];
}

/** The same enemy in a newer view, or undefined once it is gone. */
function find(view: View, enemy: Enemy): Point | undefined {
  const list = { slug: view.slugs, crow: view.crows, beetle: view.beetles, spitter: view.spitters, mole: view.moles, harvester: view.harvesters }[enemy.kind];
  return list.find(({ id }) => id === enemy.id);
}

/** Acts that make an enemy the one to shoot now: eating or stealing, or lying open to double damage. */
const PRESSING: Readonly<Record<string, number>> = { take: 4.5, eat: 4, carry: 4, peck: 3.5, dive: 3, mark: 3, flipped: 4, open: 3.5, swell: 3, rise: 3.5, blink: 4, bite: 3 };

/** What a harvester pest on the run counts for: hardly less than a thief at its crop, since it is gone within seconds. */
const RUNNER = 3.8;

/** A bloated slug is shot before it is near, like a spitter. */
const SHOT_EARLY = 2.8;

/** Bigger is sooner: what is eating, stealing or lying open now, then spitters, then what goes for a player; nearer first. */
function urgency(enemy: Enemy, me: Player, partner: Player | undefined): number {
  const base = PRESSING[enemy.act] ?? (enemy.bloated ? SHOT_EARLY : undefined) ?? (enemy.kind === "harvester" ? RUNNER : enemy.kind === "spitter" ? 2.8 : enemy.foe === partner?.slot ? 3 : enemy.foe === me.slot ? 2.5 : 1);
  return base / (1 + distance(enemy, me) / 12);
}

/** What whoever carries the Pink Wobbler goes for first: the nearest slug or spitter a step away. It does nothing to a beetle's shell and seldom meets a crow. */
function swungAt(view: View, all: readonly Enemy[], me: Player): Enemy | undefined {
  if (!gunOf("wobbler", view)) return undefined;
  return nearest(me, all.filter((each) => (each.kind === "slug" || each.kind === "spitter") && distance(each, me) < SWING_FROM));
}

/** The weapon for this enemy: the blunderbuss up close, the mortar on a crowd, the crossbow if there is one, else the Seed Shooter. */
function weaponFor(view: View, enemy: Enemy, all: readonly Enemy[], me: Player): Weapon {
  const has = (weapon: Weapon) => gunOf(weapon, view) !== null && ammoFor(weapon, view.byproducts) > 0;
  if (enemy.kind === "crow") return "shooter";
  const crowd = all.filter((each) => each.kind !== "crow" && distance(each, enemy) < CROWD).length;
  const far = distance(enemy, me);
  if (has("blunderbuss") && far < 4) return "blunderbuss";
  if (has("mortar") && crowd >= 3 && far > 5) return "mortar";
  return has("crossbow") ? "crossbow" : "shooter";
}

/** Toward the enemy until it is in range, but never closer than a lunge, and never off the land the farm may use. */
function standFor(me: Player, enemy: Point, range: number): Point {
  const far = distance(me, enemy);
  if (far <= range) return me;
  const share = (far - range + KEEP_OUT) / far;
  return clampToOpen({ x: me.x + (enemy.x - me.x) * share, z: me.z + (enemy.z - me.z) * share });
}

/** The closest of the eight ways a player can walk. */
const eighth = ({ x, z }: Point): MoveInput => {
  const axis = (value: number) => (Math.abs(value) < 0.38 ? 0 : value > 0 ? 1 : -1);
  return { x: axis(x), z: axis(z) };
};

/**
 * The keys held while shooting: round whatever hunts this player, backing off when it is close, and out of the attacks they
 * know of. `side`: which way round, 1 or -1, unless something is in the way.
 */
export function strafe(view: View, me: Player, target: Point, side: 1 | -1, known: readonly Attack[]): MoveInput {
  const from = nearest(me, enemiesOf(view).filter(({ foe }) => foe === me.slot)) ?? target;
  const gap = distance(me, from) || 1;
  const away = { x: (me.x - from.x) / gap, z: (me.z - from.z) / gap };
  const back = gap < KEEP_AWAY ? 1 : 0;
  const solids = solidsOf(view);
  const isFree = ({ x, z }: MoveInput) => {
    const ahead = { x: me.x + x * LOOK_AHEAD, z: me.z + z * LOOK_AHEAD };
    return isOpen(ahead) && !solids.some((box) => isInside(ahead, box, PLAYER_RADIUS)) && !wayOutOf(known, ahead);
  };
  const round = [side, -side].map((each) => eighth({ x: away.x * back - away.z * each, z: away.z * back + away.x * each }));
  // Cornered on both sides: back to the middle of the farm.
  return round.find(isFree) ?? eighth({ x: -me.x / 10, z: -me.z / 10 });
}

/** E is held this much longer than a revive takes, in milliseconds, since letting go early starts it over. */
const REVIVE_SPARE_MS = 300;

/** The one thing to do now at night, after dodging. Null means go wait at the next way in. */
export function nightJob(view: View, me: Player, partner: Player | undefined): Job | null {
  if (partner?.hp === 0) return { key: "revive", to: partner, near: REVIVE_REACH - 0.4, act: (hands) => hands.key("KeyE", REVIVE_SECONDS * 1000 + REVIVE_SPARE_MS) };
  const all = enemiesOf(view);
  const staggered = nearest(me, all.filter((each) => (each.staggered ?? 0) > 0.3 && distance(each, me) < 6));
  if (staggered) return { key: `finish ${staggered.id}`, to: staggered, near: FINISH.reach - 0.5, act: (hands) => hands.key("KeyE", 80) };
  const mound = nearest(me, view.moles.filter((mole) => !isUp(mole) && isOpen(mole, view.land) && distance(mole, me) < MOUND_NEAR));
  if (mound) return { key: `stomp ${mound.id}`, to: mound, near: MOLE.stompReach - 0.5, act: (hands) => hands.key("KeyE", 80) };
  const swung = swungAt(view, all, me);
  const target = swung ?? [...all].sort((a, b) => urgency(b, me, partner) - urgency(a, me, partner))[0];
  if (!target) return null;
  const weapon = swung ? "wobbler" : weaponFor(view, target, all, me);
  const range = flightDistance(weapon, distance(me, target), view) * 0.85;
  // A beetle slams whoever stands close for long, so it is fought from further off.
  const keep = target.kind === "beetle" ? BEETLE.slamReach + 1 : 0;
  return {
    key: `shoot ${target.kind} ${target.id}`,
    to: distance(me, target) < keep ? me : standFor(me, target, Math.max(range, keep)),
    near: 0.8,
    act: async (hands, now) => {
      const still = find(now, target);
      // Going round what it swings at would carry a player out of reach of it.
      if (still && (await hands.take(weapon, "weapon"))) await hands.fire(still, 350, weapon === "wobbler" ? undefined : (later) => find(later, target));
    },
  };
}

/** Where to wait when nothing is in sight: inside the way the next wave comes through. */
export function waitSpot(view: View): Point | null {
  const way = view.night?.from[0];
  return way ? insideOf(way) : null;
}
