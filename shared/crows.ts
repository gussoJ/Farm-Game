import { along, angleTo, type Moved, moveToward, nearestExit } from "./enemies";
import { cleared, tileCenter } from "./field";
import { nextRandom } from "./random";
import { type Crow, type CrowAct, distance, type Farm, type Point } from "./state";
import { CROPS, CROW, QUEEN, SLOWED_SPEED } from "./tuning";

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

/** The `count` crops worth most, best first: seed price times how far each has grown. */
function mostValuableOf({ tiles }: Pick<Farm, "tiles">, count: number): readonly number[] {
  const worth = tiles.flatMap(({ crop, grown }, tile) => (crop ? [{ tile, value: CROPS[crop].seedPrice * (grown + 1) }] : []));
  return worth.toSorted((a, b) => b.value - a.value || a.tile - b.tile).slice(0, count).map(({ tile }) => tile);
}

/** The crop worth most: its seed price times how far it has grown. `ahead`: how many of the best others are after, while there are more. */
export function mostValuable(farm: Pick<Farm, "tiles">, ahead = 0): number | null {
  return mostValuableOf(farm, ahead + 1).at(-1) ?? null;
}

const away = (crow: Crow) => nearestExit(crow, CROW.hideDistance);
const isHome = (crow: Crow, spot: Point) => distance(crow, spot) <= 0.01;

const arrive: ActStep = (moved, crow, seconds) => {
  const onRing = along(CENTER, angleTo(CENTER, crow), CROW.circleRadius);
  const next = fly(crow, onRing, CROW.speed, CROW.height, seconds);
  return withCrow(moved, isHome(next, onRing) ? become(next, "circle") : next);
};

/** Any crop, each as likely as the next: not the one it went for last, nor one another crow is after or went for, while another is left. */
function chosen(farm: Farm, crow: Crow): readonly [tile: number | null, random: number] {
  const crops = farm.tiles.flatMap(({ crop }, tile) => (crop ? [tile] : []));
  const theirs = new Set(farm.crows.flatMap((each) => (each.id === crow.id || each.full ? [] : [each.target, each.last, ...(each.marks ?? [])])));
  const free = crops.filter((tile) => !theirs.has(tile));
  const isNew = (tile: number) => tile !== crow.last;
  const pool = [free.filter(isNew), free, crops.filter(isNew), crops].find((each) => each.length > 0);
  if (!pool) return [null, farm.random];
  const [value, random] = nextRandom(farm.random);
  return [pool[Math.floor(value * pool.length)] ?? null, random];
}

/** Circles the farm, then picks a crop. With nothing left to steal, it goes. */
/** Crows take turns: one marks, dives and pecks while the rest keep circling, so there is always exactly one to stop. */
const isTaken = ({ crows }: Farm, crow: Crow) => crows.some((each) => each.id !== crow.id && (each.act === "mark" || each.act === "dive" || each.act === "peck"));

const circle: ActStep = (moved, crow, seconds) => {
  if (isOver(crow, CROW.circleSeconds) && !isTaken(moved.farm, crow)) {
    const [target, random] = chosen(moved.farm, crow);
    if (target === null) return withCrow(moved, become(crow, "leave", { full: true }));
    const marked = become(crow, "mark", { target, last: target, angle: angleTo(crow, tileCenter(target)) });
    return withCrow({ ...moved, farm: { ...moved.farm, random }, events: [...moved.events, { type: "marked", id: crow.id, tile: target }] }, marked);
  }
  return withCrow(moved, flown(crow, seconds));
};

/** Round the farm, high and out of reach. */
function flown(crow: Crow, seconds: number): Crow {
  const turn = angleTo(CENTER, crow) + (CROW.speed / CROW.circleRadius) * seconds;
  return fly(crow, along(CENTER, turn, CROW.circleRadius), CROW.speed, CROW.height, seconds);
}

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
  const tiles = moved.farm.tiles.map((each, index) => (index === tile ? cleared(each) : each));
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

/** After her call she goes on where it stopped her, so a call never buys her a pass the night did not plan. */
function resumed(moved: Moved, queen: Crow): Moved {
  const [tile] = queen.marks ?? [];
  if (queen.full || tile === undefined) return withCrow(moved, become(queen, queen.full ? "leave" : "arrive"));
  const dived = { type: "dived", id: queen.id, tile, x: queen.x, z: queen.z } as const;
  return withCrow({ ...moved, events: [...moved.events, dived] }, become(queen, "dive", { target: tile }));
}

/** A call answered: crows that come and do what crows do. */
const call: ActStep = (moved, queen, seconds) => {
  const lower = { ...queen, height: Math.max(CROW.markHeight, queen.height - CROW.climbSpeed * seconds) };
  if (!isOver(queen, QUEEN.callSeconds)) return withCrow(moved, lower);
  const { nextId } = moved.farm;
  const helpers = Array.from({ length: QUEEN.calls }, (_, index): Crow => ({ ...lower, id: nextId + index, hp: CROW.hp, act: "arrive", since: 0, target: null, loot: null, scares: 0, full: false, queen: undefined, marks: undefined, called: undefined }));
  const answered = { ...moved, farm: { ...moved.farm, nextId: nextId + QUEEN.calls, crows: [...moved.farm.crows, ...helpers] }, events: [...moved.events, { type: "called", id: queen.id, x: queen.x, z: queen.z } as const] };
  return resumed(answered, { ...lower, called: true });
};

/** The queen does not wait her turn: she marks the best three at once. */
const queenCircle: ActStep = (moved, queen, seconds) => {
  if (!isOver(queen, CROW.circleSeconds)) return withCrow(moved, flown(queen, seconds));
  const marks = mostValuableOf(moved.farm, QUEEN.marks);
  const [target] = marks;
  if (target === undefined) return withCrow(moved, become(queen, "leave", { full: true }));
  const marked = marks.map((tile) => ({ type: "marked", id: queen.id, tile }) as const);
  return withCrow({ ...moved, events: [...moved.events, ...marked] }, become(queen, "mark", { target, marks, angle: angleTo(queen, tileCenter(target)) }));
};

/** Her marks are done: unhurt, she comes round once more, so a pair always gets to meet her; else she leaves. */
function passOver(queen: Crow): Crow {
  if (queen.hp === QUEEN.hp && !queen.again) return become(queen, "circle", { target: null, marks: [], again: true });
  return become(queen, "leave", { target: null, marks: [], full: true });
}

/** Low along her marks, snatching each crop as she passes and hurting whoever stands under her; then away. */
const sweep: ActStep = (moved, queen, seconds) => {
  const [target, ...rest] = (queen.marks ?? []).filter((tile) => hasCrop(moved.farm, tile));
  if (target === undefined) return withCrow(moved, passOver(queen));
  const next = fly(queen, tileCenter(target), CROW.diveSpeed, QUEEN.skimHeight, seconds);
  const hazard = { x: next.x, z: next.z, radius: QUEEN.radius, damage: CROW.diveDamage, by: queen.id, angle: next.angle };
  const hurting = next.height <= QUEEN.skimHeight + 0.5 ? { ...moved, hazards: [...moved.hazards, hazard] } : moved;
  if (!isHome(next, tileCenter(target))) return withCrow(hurting, { ...next, target, marks: [target, ...rest] });
  const crop = moved.farm.tiles[target]?.crop;
  const tiles = moved.farm.tiles.map((each, index) => (index === target ? cleared(each) : each));
  const report = { ...moved.farm.report, eaten: moved.farm.report.eaten + 1 };
  const stole = crop ? [{ type: "stole", id: queen.id, tile: target, crop } as const] : [];
  const taken = { ...hurting, farm: { ...hurting.farm, tiles, report }, events: [...hurting.events, ...stole] };
  // Decided as she takes her last, so her marks alone say whether a call found her in the middle of a pass.
  return withCrow(taken, rest[0] === undefined ? passOver(next) : { ...next, target: rest[0], marks: rest });
};

const ACTS: Readonly<Record<CrowAct, ActStep>> = { arrive, circle, mark, dive, peck, carry, flee, leave, call };
const QUEEN_ACTS: Readonly<Record<CrowAct, ActStep>> = { ...ACTS, circle: queenCircle, dive: sweep, peck: sweep, carry: leave };

/** At half health, once, the queen stops to call her crows. */
function calling(queen: Crow): Crow {
  const isHurt = queen.hp <= QUEEN.hp / 2 && !queen.called && queen.act !== "call";
  return isHurt ? become(queen, "call") : queen;
}

export function stepCrows(moved: Moved, seconds: number): Moved {
  return moved.farm.crows.reduce<Moved>((next, before) => {
    const crow = { ...before, since: before.since + seconds, slowed: Math.max(0, before.slowed - seconds) };
    if (!crow.queen) return ACTS[crow.act](next, crow, seconds);
    const queen = calling(crow);
    return QUEEN_ACTS[queen.act](next, queen, seconds);
  }, moved);
}
