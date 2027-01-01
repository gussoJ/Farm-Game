// Things that lie about by day: placed at dawn, gone by dusk.
import { isThrown } from "./mushrooms";
import { nextRandom } from "./random";
import { type CropId, distance, type Farm, type Find, type FindKind, type Point } from "./state";
import { BUILD_CLEARANCE, FINDS, KITCHEN_REACH, NOTICE_BOARD } from "./tuning";
import { FENCE_LINE, isBuildableGround, SQUARE_COUNT, squareAt, squareCenter } from "./world";

const KINDS: readonly FindKind[] = ["branch", "mushrooms", "crate"];
const CROP_IDS: readonly CropId[] = ["carrot", "tomato", "pumpkin"];
/** Random tries per find. On a bare farm about one find in a few hundred misses them all; then the squares are gone through in order. */
const TRIES = 20;

type Dice = Pick<Farm, "random">;

function roll(dice: Dice): readonly [number, Dice] {
  const [value, random] = nextRandom(dice.random);
  return [value, { random }];
}

/** A free spot just inside the fence, on one of its four sides. */
function byTheFence(along: number, side: number): Point {
  const { west, east, north, south } = FENCE_LINE;
  const gap = FINDS.fenceGap;
  const x = west + gap + along * (east - west - 2 * gap);
  const z = north + gap + along * (south - north - 2 * gap);
  return [{ x, z: north + gap }, { x, z: south - gap }, { x: west + gap, z }, { x: east - gap, z }][side] ?? { x, z: north + gap };
}

function isFree(farm: Pick<Farm, "structures" | "thorns">, taken: readonly Point[], point: Point): boolean {
  const square = squareAt(point);
  if (square === null || !isBuildableGround(square, false, BUILD_CLEARANCE)) return false;
  // E reads the board, so a find there would be picked up by the same press.
  if (distance(point, NOTICE_BOARD) <= KITCHEN_REACH + FINDS.reach) return false;
  // A grown thornbush is wider and taller than any find, and would hide it.
  const built = [...farm.structures, ...farm.thorns].some((each) => each.square === square);
  return !built && !taken.some((each) => squareAt(each) === square);
}

/** A spot for a find of this kind, or null if none turned up. */
function spotFor(farm: Pick<Farm, "structures" | "thorns">, kind: FindKind, taken: readonly Point[], dice: Dice): readonly [Point | null, Dice] {
  let now = dice;
  for (let tries = 0; tries < TRIES; tries += 1) {
    const [first, afterFirst] = roll(now);
    const [second, afterSecond] = roll(afterFirst);
    now = afterSecond;
    const point = kind === "mushrooms" ? byTheFence(first, Math.floor(second * 4)) : squareCenter(Math.floor(first * SQUARE_COUNT));
    if (isFree(farm, taken, point)) return [point, now];
  }
  // A farm hedged with thornbushes can miss every try. Then the next free square after one last roll takes it.
  const [start, after] = roll(now);
  const from = Math.floor(start * SQUARE_COUNT);
  for (let step = 0; step < SQUARE_COUNT; step += 1) {
    const point = squareCenter((from + step) % SQUARE_COUNT);
    if (isFree(farm, taken, point)) return [point, after];
  }
  return [null, after];
}

type Placed = Pick<Farm, "finds" | "random" | "nextId">;

/** One more find beside those already placed, if a spot turns up. Takes random numbers and an id. */
function placeOne(farm: Pick<Farm, "structures" | "thorns">, placed: Placed): Placed {
  const [kindRoll, afterKind] = roll(placed);
  const [cropRoll, afterCrop] = roll(afterKind);
  const kind = KINDS[Math.floor(kindRoll * KINDS.length)] ?? "branch";
  const [spot, after] = spotFor(farm, kind, placed.finds, afterCrop);
  if (!spot) return { ...placed, random: after.random };
  const find: Find = { id: placed.nextId, kind, crop: CROP_IDS[Math.floor(cropRoll * CROP_IDS.length)] ?? "carrot", ...spot };
  return { finds: [...placed.finds, find], random: after.random, nextId: placed.nextId + 1 };
}

/** This morning's finds, beside the mushrooms somebody threw and left. Takes random numbers and ids. */
export function placeFinds(farm: Farm): Placed {
  const [countRoll, start] = roll(farm);
  const count = FINDS.least + Math.floor(countRoll * (FINDS.most - FINDS.least + 1));
  return Array.from({ length: count }).reduce<Placed>((placed) => placeOne(farm, placed), { finds: farm.finds.filter(isThrown), random: start.random, nextId: farm.nextId });
}

/** One find on top of those already lying about: what a good night pays. */
export function oneMoreFind(farm: Farm): Placed {
  return placeOne(farm, { finds: farm.finds, random: farm.random, nextId: farm.nextId });
}
