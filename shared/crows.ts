import { along, angleTo, type Moved, moveToward, nearestExit } from "./enemies";
import { tileCenter } from "./field";
import { type Crow, type CrowAct, distance, EMPTY_TILE, type Farm, type Point } from "./state";
import { CROPS, CROW, SLOWED_SPEED } from "./tuning";

type ActStep = (moved: Moved, crow: Crow, seconds: number) => Moved;

/** It circles over the middle of the farm. */
const CENTER: Point = { x: 0, z: 0 };

function become(crow: Crow, act: CrowAct, changes: Partial<Crow> = {}): Crow {
  return { ...crow, ...changes, act, since: 0 };
}

function withCrow(moved: Moved, next: Crow): Moved {
  return { ...moved, farm: { ...moved.farm, crows: moved.farm.crows.map((each) => (each.id === next.id ? next : each)) } };
}

function withoutCrow(moved: Moved, { id }: Crow): Moved {
  return { ...moved, farm: { ...moved.farm, crows: moved.farm.crows.filter((each) => each.id !== id) } };
}

const isOver = (crow: Crow, seconds: number) => crow.since >= seconds - 1e-9;

/** Flies toward a spot at a height, and says whether it got there. */
function fly(crow: Crow, to: Point, speed: number, height: number, seconds: number): Crow {
  const slowed = crow.slowed > 0 ? SLOWED_SPEED : 1;
  const spot = moveToward(crow, to, speed * slowed * seconds);
  const climb = CROW.climbSpeed * seconds;
  const angle = distance(crow, to) > 0 ? angleTo(crow, to) : crow.angle;
  return { ...crow, ...spot, angle, height: Math.min(crow.height + climb, Math.max(crow.height - climb, height)) };
}

/** The crop worth most: its seed price times how far it has grown. */
export function mostValuable({ tiles }: Pick<Farm, "tiles">): number | null {
  const best = tiles.reduce<{ readonly tile: number; readonly value: number } | null>((found, { crop, grown }, tile) => {
    const value = crop ? CROPS[crop].seedPrice * (grown + 1) : 0;
    return value > (found?.value ?? 0) ? { tile, value } : found;
  }, null);
  return best?.tile ?? null;
}

const away = (crow: Crow) => nearestExit(crow, CROW.hideDistance);
const isHome = (crow: Crow, spot: Point) => distance(crow, spot) <= 0.01;

const arrive: ActStep = (moved, crow, seconds) => {
  const onRing = along(CENTER, angleTo(CENTER, crow), CROW.circleRadius);
  const next = fly(crow, onRing, CROW.speed, CROW.height, seconds);
  return withCrow(moved, isHome(next, onRing) ? become(next, "circle") : next);
};

/** Circles the farm, then picks the most valuable crop. With nothing left to steal, it goes. */
/** Crows take turns: one marks, dives and pecks while the rest keep circling, so there is always exactly one to stop. */
const isTaken = ({ crows }: Farm, crow: Crow) => crows.some((each) => each.id !== crow.id && (each.act === "mark" || each.act === "dive" || each.act === "peck"));

const circle: ActStep = (moved, crow, seconds) => {
  if (isOver(crow, CROW.circleSeconds) && !isTaken(moved.farm, crow)) {
    const target = mostValuable(moved.farm);
    if (target === null) return withCrow(moved, become(crow, "leave", { full: true }));
    const marked = become(crow, "mark", { target, angle: angleTo(crow, tileCenter(target)) });
    return withCrow({ ...moved, events: [...moved.events, { type: "marked", id: crow.id, tile: target }] }, marked);
  }
  const turn = angleTo(CENTER, crow) + (CROW.speed / CROW.circleRadius) * seconds;
  return withCrow(moved, fly(crow, along(CENTER, turn, CROW.circleRadius), CROW.speed, CROW.height, seconds));
};

/** Its crop was taken from under it: back up to circle again. */
const lost = (moved: Moved, crow: Crow) => withCrow(moved, become(crow, "circle", { target: null }));
const hasCrop = (farm: Farm, tile: number | null) => tile !== null && farm.tiles[tile]?.crop != null;

/** It comes down within reach while it picks its crop. */
const mark: ActStep = (moved, crow, seconds) => {
  if (!hasCrop(moved.farm, crow.target)) return lost(moved, crow);
  const lower = { ...crow, height: Math.max(CROW.markHeight, crow.height - CROW.climbSpeed * seconds) };
  if (!isOver(crow, CROW.markSeconds) || crow.target === null) return withCrow(moved, lower);
  const dived = { type: "dived", id: crow.id, tile: crow.target, x: crow.x, z: crow.z } as const;
  return withCrow({ ...moved, events: [...moved.events, dived] }, become(lower, "dive"));
};

/** Straight down at the crop. Its low end, the last moment of the dive, hurts whoever stands in the way. */
const dive: ActStep = (moved, crow, seconds) => {
  if (!hasCrop(moved.farm, crow.target) || crow.target === null) return lost(moved, crow);
  const crop = tileCenter(crow.target);
  const left = distance(crow, crop);
  const spot = moveToward(crow, crop, CROW.diveSpeed * seconds);
  const height = left === 0 ? 0 : crow.height * (distance(spot, crop) / left);
  const next = { ...crow, ...spot, height };
  const isLow = distance(spot, crop) <= CROW.diveSpeed * CROW.diveLowSeconds;
  const hazard = { ...spot, radius: CROW.diveRadius, damage: CROW.diveDamage, by: crow.id, angle: crow.angle };
  const hurting = isLow ? { ...moved, hazards: [...moved.hazards, hazard] } : moved;
  return withCrow(hurting, isHome(next, crop) ? become(next, "peck") : next);
};

const peck: ActStep = (moved, crow) => {
  const crop = crow.target === null ? null : moved.farm.tiles[crow.target]?.crop;
  if (!crop || crow.target === null) return lost(moved, crow);
  if (!isOver(crow, CROW.peckSeconds)) return withCrow(moved, crow);
  const tile = crow.target;
  const tiles = moved.farm.tiles.map((each, index) => (index === tile ? EMPTY_TILE : each));
  const stole = { type: "stole", id: crow.id, tile, crop } as const;
  return withCrow({ ...moved, farm: { ...moved.farm, tiles }, events: [...moved.events, stole] }, become(crow, "carry", { loot: crop, full: true }));
};

/** Off the farm with its crop, low and slow. Gone, the crop counts as eaten. */
const carry: ActStep = (moved, crow, seconds) => {
  const exit = away(crow);
  const next = fly(crow, exit, CROW.carrySpeed, CROW.carryHeight, seconds);
  if (!isHome(next, exit) || !crow.loot) return withCrow(moved, next);
  const report = { ...moved.farm.report, eaten: moved.farm.report.eaten + 1 };
  const escaped = { type: "escaped", id: crow.id, crop: crow.loot } as const;
  return withoutCrow({ ...moved, farm: { ...moved.farm, report }, events: [...moved.events, escaped] }, crow);
};

/** Scared off before its theft: it waits out of reach, then tries again. */
const flee: ActStep = (moved, crow, seconds) => {
  if (isOver(crow, CROW.fleeSeconds)) return withCrow(moved, become(crow, "arrive"));
  return withCrow(moved, fly(crow, away(crow), CROW.speed, CROW.height, seconds));
};

const leave: ActStep = (moved, crow, seconds) => {
  const next = fly(crow, away(crow), CROW.speed, CROW.height, seconds);
  return isHome(next, away(crow)) ? withoutCrow(moved, crow) : withCrow(moved, next);
};

const ACTS: Readonly<Record<CrowAct, ActStep>> = { arrive, circle, mark, dive, peck, carry, flee, leave };

export function stepCrows(moved: Moved, seconds: number): Moved {
  return moved.farm.crows.reduce<Moved>((next, before) => {
    const crow = { ...before, since: before.since + seconds, slowed: Math.max(0, before.slowed - seconds) };
    return ACTS[crow.act](next, crow, seconds);
  }, moved);
}
