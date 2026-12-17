// What the player does at dusk and at night: walls at the ways in, then the most urgent enemy.
import type { View } from "../../shared/snapshot";
import { type Crow, distance, nearest, type Player, type Point, type Slug, type Weapon } from "../../shared/state";
import { ammoFor, flightDistance, gunOf } from "../../shared/weapons";
import { clampToOpen, entranceById, isBuildableGround, squareAt, squareCenter, type EntranceId } from "../../shared/world";
import { BUILD_CLEARANCE, BUILD_REACH, FINISH, REVIVE_REACH } from "../../shared/tuning";
import type { Job } from "./day";

/** How far inside a way in the player waits, and builds, in meters. */
const INSIDE = 3.5;
/** Walls put at one way in. */
const WALLS_PER_WAY = 3;
/** Enemies this close together are a crowd for the mortar, in meters. */
const CROWD = 2.5;
const KEEP_OUT = 0.6;

type Enemy = (Slug & { readonly flies: false }) | (Crow & { readonly flies: true });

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
    return {
      key: `wall ${square}`,
      to: insideOf(way, INSIDE + 0.8),
      near: BUILD_REACH - 1,
      act: async (hands) => {
        if (await hands.take("wall", "build")) await hands.click(spot);
      },
    };
  }
  const first = ways[0];
  return first && distance(me, insideOf(first)) > 1.5 ? { key: `wait ${first}`, to: insideOf(first), near: 1, act: async () => {} } : null;
}

function enemiesOf(view: View): readonly Enemy[] {
  return [...view.slugs.map((slug) => ({ ...slug, flies: false as const })), ...view.crows.map((crow) => ({ ...crow, flies: true as const }))].filter(({ full }) => !full);
}

/** Bigger is sooner: what is eating or stealing now, then what goes for a player, then the rest; nearer first. */
function urgency(enemy: Enemy, me: Player, partner: Player | undefined): number {
  const base = enemy.flies
    ? { carry: 4, peck: 3.5, dive: 3, mark: 3 }[enemy.act as string] ?? 1
    : enemy.act === "eat"
      ? 4
      : enemy.foe === partner?.slot
        ? 3
        : enemy.foe === me.slot
          ? 2.5
          : 1;
  return base / (1 + distance(enemy, me) / 12);
}

/** The weapon for this enemy: the blunderbuss up close, the mortar on a crowd, the crossbow if there is one, else the Seed Shooter. */
function weaponFor(view: View, enemy: Enemy, all: readonly Enemy[], me: Player): Weapon {
  const has = (weapon: Weapon) => gunOf(weapon, view) !== null && ammoFor(weapon, view.byproducts) > 0;
  if (enemy.flies) return "shooter";
  const crowd = all.filter((each) => !each.flies && distance(each, enemy) < CROWD).length;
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

/** The one thing to do now at night, after dodging. Null means go wait at the next way in. */
export function nightJob(view: View, me: Player, partner: Player | undefined): Job | null {
  if (partner?.hp === 0) return { key: "revive", to: partner, near: REVIVE_REACH - 0.4, act: (hands) => hands.key("KeyE", 1500) };
  const all = enemiesOf(view);
  const staggered = nearest(me, all.filter((each) => (each.staggered ?? 0) > 0.3 && distance(each, me) < 6));
  if (staggered) return { key: `finish ${staggered.id}`, to: staggered, near: FINISH.reach - 0.5, act: (hands) => hands.key("KeyE", 80) };
  const target = [...all].sort((a, b) => urgency(b, me, partner) - urgency(a, me, partner))[0];
  if (!target) return null;
  const weapon = weaponFor(view, target, all, me);
  const range = flightDistance(weapon, distance(me, target)) * 0.85;
  return {
    key: `shoot ${target.id}`,
    to: standFor(me, target, range),
    near: 0.8,
    act: async (hands, now) => {
      const still = [...now.slugs, ...now.crows].find(({ id }) => id === target.id);
      if (still && (await hands.take(weapon, "weapon"))) await hands.fire(still, 350);
    },
  };
}

/** Where to wait when nothing is in sight: inside the way the next wave comes through. */
export function waitSpot(view: View): Point | null {
  const way = view.night?.from[0];
  return way ? insideOf(way) : null;
}
