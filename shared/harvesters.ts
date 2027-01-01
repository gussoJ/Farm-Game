// The harvester pest: runs for the crop worth most and off with it, or across the farm with a gold sack (docs/PHASE8.md, section 3).
import { mostValuable } from "./crows";
import { angleTo, type Moved, moveToward, pushed, type StepPests, wayOut } from "./enemies";
import { cleared, tileAt, tileCenter } from "./field";
import { nextRandom } from "./random";
import { routeTo } from "./route";
import { type CropId, distance, type Farm, type GameEvent, type Harvester, type HarvesterAct, type Material, nearest, type Point, type Slot } from "./state";
import { aroundTurret } from "./structures";
import { GOLDEN_SEED_CHANCE, HARVESTER, SACK_MATERIALS, SLOWED_SPEED, STEALING } from "./tuning";
import { ALL_ENTRANCES, farthestWay, fenceFor } from "./world";

/** One more of them. It stands `wait` seconds out in the trees before it runs. With a sack it makes for the way in across the farm. */
export function spawnHarvester(farm: Farm, at: Point, isLoaded = false, wait = 0): Farm {
  const from = nearest(at, ALL_ENTRANCES.map(({ id, spawn }) => ({ ...spawn, id })));
  const sack = isLoaded && from ? { loaded: true, to: farthestWay(from.id, farm.land) } : {};
  const harvester: Harvester = { ...at, id: farm.nextId, hp: HARVESTER.hp, maxHp: HARVESTER.hp, act: "run", since: -wait, angle: angleTo(at, { x: 0, z: 0 }), slowed: 0, loot: null, ...sack };
  return { ...farm, nextId: farm.nextId + 1, harvesters: [...farm.harvesters, harvester] };
}

type ActStep = (moved: Moved, harvester: Harvester, seconds: number) => Moved;

const become = (harvester: Harvester, act: HarvesterAct, changes: Partial<Harvester> = {}): Harvester => ({ ...harvester, ...changes, act, since: 0 });

const withHarvester = (moved: Moved, next: Harvester): Moved => ({ ...moved, farm: { ...moved.farm, harvesters: moved.farm.harvesters.map((each) => (each.id === next.id ? next : each)) } });

const withoutHarvester = (moved: Moved, { id }: Harvester): Moved => ({ ...moved, farm: { ...moved.farm, harvesters: moved.farm.harvesters.filter((each) => each.id !== id) } });

const isAt = (harvester: Point, spot: Point): boolean => distance(harvester, spot) <= 0.01;

/** One step of the way to `goal`: round turrets, over walls and never through the fence. */
function runTo(farm: Farm, harvester: Harvester, goal: Point, seconds: number): Harvester {
  const { next } = routeTo(harvester, goal, farm.land);
  const ahead = moveToward(harvester, next, HARVESTER.speed * (harvester.slowed > 0 ? SLOWED_SPEED : 1) * seconds);
  const { x, z } = pushed(farm, harvester, aroundTurret(farm, harvester, ahead, next), fenceFor(farm.land));
  return { ...harvester, x, z, angle: isAt(harvester, { x, z }) ? harvester.angle : angleTo(harvester, { x, z }) };
}

/** The crop this one is after: the one worth most, or the next best for each that came before it and has none yet. */
function cropFor(farm: Farm, { id }: Harvester): number | null {
  const ahead = farm.harvesters.filter((each) => each.id < id && !each.loaded && each.act !== "carry").length;
  return mostValuable(farm, ahead);
}

/** Across the farm with its sack, and gone. */
function cross(moved: Moved, harvester: Harvester, seconds: number): Moved {
  const way = ALL_ENTRANCES.find(({ id }) => id === harvester.to);
  const exit = way?.spawn ?? wayOut(harvester, moved.farm.land);
  return isAt(harvester, exit) ? withoutHarvester(moved, harvester) : withHarvester(moved, runTo(moved.farm, harvester, exit, seconds));
}

const run: ActStep = (moved, harvester, seconds) => {
  if (harvester.since < 0) return withHarvester(moved, harvester);
  if (harvester.loaded) return cross(moved, harvester, seconds);
  const tile = cropFor(moved.farm, harvester);
  if (tile === null) return withHarvester(moved, become(harvester, "carry"));
  const next = runTo(moved.farm, harvester, tileCenter(tile), seconds);
  return withHarvester(moved, isAt(next, tileCenter(tile)) ? become(next, "take") : next);
};

/** Pulls at the crop it stands on. When the ring over it is full, off it goes with it. */
const take: ActStep = (moved, harvester) => {
  const tile = tileAt(harvester);
  const crop = tile === null ? null : moved.farm.tiles[tile]?.crop;
  if (tile === null || !crop) return withHarvester(moved, become(harvester, "run"));
  if (harvester.since < HARVESTER.takeSeconds - 1e-9) return withHarvester(moved, harvester);
  const tiles = moved.farm.tiles.map((each, index) => (index === tile ? cleared(each) : each));
  const stole = { type: "stole", id: harvester.id, tile, crop, thief: "harvester" } as const;
  return withHarvester({ ...moved, farm: { ...moved.farm, tiles }, events: [...moved.events, stole] }, become(harvester, "carry", { loot: crop }));
};

/** Out by the nearest way. Its crop counts as eaten once it is gone. */
const carry: ActStep = (moved, harvester, seconds) => {
  const exit = wayOut(harvester, moved.farm.land);
  if (!isAt(harvester, exit)) return withHarvester(moved, runTo(moved.farm, harvester, exit, seconds));
  const left = withoutHarvester(moved, harvester);
  if (!harvester.loot) return left;
  const report = { ...left.farm.report, eaten: left.farm.report.eaten + 1 };
  return { ...left, farm: { ...left.farm, report }, events: [...left.events, { type: "escaped", id: harvester.id, crop: harvester.loot }] };
};

/** Dazed where it was thrown. */
const hurt: ActStep = (moved, harvester) => withHarvester(moved, harvester.since >= STEALING.dazeSeconds - 1e-9 ? become(harvester, "run") : harvester);

const ACTS: Readonly<Record<HarvesterAct, ActStep>> = { run, take, carry, hurt };

export const stepHarvesters: StepPests = (moved, _players, seconds) =>
  moved.farm.harvesters.reduce<Moved>((next, before) => {
    // Staggered, it sways where it is; hits.ts counts the stagger down.
    if ((before.staggered ?? 0) > 0) return next;
    const harvester = { ...before, since: before.since + seconds, slowed: Math.max(0, before.slowed - seconds) };
    return ACTS[harvester.act](next, harvester, seconds);
  }, moved);

interface Left {
  readonly farm: Farm;
  readonly events: readonly GameEvent[];
}

const MATERIALS: readonly Material[] = ["slime", "feathers", "shell"];

/** A gold sack bursts: some of whatever material the farm is shortest of, flying to `slot`, or to whoever is nearest. */
function openSack(farm: Farm, { x, z }: Point, slot: Slot | null): Left {
  const least = MATERIALS.reduce((best, each) => (farm.materials[each] < farm.materials[best] ? each : best));
  const materials = { ...farm.materials, [least]: farm.materials[least] + SACK_MATERIALS };
  return { farm: { ...farm, materials }, events: [{ type: "sackBurst", material: least, x, z }, ...Array.from({ length: SACK_MATERIALS }, (): GameEvent => ({ type: "gained", material: least, slot, x, z }))] };
}

/**
 * What one leaves as it dies, beside the crop it let go of: once in a while a golden seed of that crop, or of the one it was after.
 * `isEarned`: a player killed it, not a turret. Without that a gold sack leaves nothing, like any material.
 */
export function leavings(farm: Farm, harvester: Harvester, slot: Slot | null, isEarned: boolean): Left {
  const { x, z, loot, loaded } = harvester;
  if (loaded) return isEarned ? openSack(farm, harvester, slot) : { farm, events: [] };
  const [value, random] = nextRandom(farm.random);
  if (value >= GOLDEN_SEED_CHANCE) return { farm: { ...farm, random }, events: [] };
  const wanted = loot ?? farm.tiles[(harvester.act === "take" ? tileAt(harvester) : cropFor(farm, harvester)) ?? -1]?.crop;
  // Nobody can plant a mushroom.
  const crop: CropId = wanted && wanted !== "mushroom" ? wanted : "carrot";
  const goldenSeeds = { ...farm.goldenSeeds, [crop]: farm.goldenSeeds[crop] + 1 };
  return { farm: { ...farm, random, goldenSeeds }, events: [{ type: "goldenSeed", crop, x, z }] };
}
