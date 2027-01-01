// The first numbers of docs/PHASE17.md, section 5: nights nobody fights, on the farm of heldFarm.ts. By itself this file plays
// a few nights, to see that the measuring holds together and that the nights the target rests on stand. All of it, the plan's ten seeds for each round with plain walls and walls of 155,
// written to a file as a table:
//   HELD_TABLE=held.txt npx vitest run shared/heldNights.test.ts
// HELD_ROUNDS=15,16 and HELD_SEEDS=30 ask for other rounds and more seeds.
import { writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { settledAtDusk, watchedFarm } from "./heldFarm";
import { duskOf, type HeldNight, heldNight } from "./heldNight";
import { waysOf } from "./nights";
import { WALL } from "./tuning";

const TABLE = process.env["HELD_TABLE"];
const ROUNDS = (process.env["HELD_ROUNDS"] ?? "17,19,21,22").split(",").map(Number);
const SEEDS = Array.from({ length: Number(process.env["HELD_SEEDS"] ?? 10) }, (_, index) => index + 1);
/** Plain walls, and the most a build gives them. */
const WALLS = [WALL.hp, 155];
const watched = (round: number, seed: number, wallHp: number = WALL.hp): HeldNight => heldNight(watchedFarm(round), round, seed, settledAtDusk(wallHp));
const mean = (values: readonly number[]): number => values.reduce((sum, each) => sum + each, 0) / values.length;

test("a watched night on the plan's farm is counted whole, and is the same night whenever it is played", { timeout: 120_000 }, () => {
  const night = watched(21, 4);

  expect(night).toMatchObject({ ordinary: true, crops: 60 });
  expect(night.lost).toBeGreaterThanOrEqual(0);
  expect(night.lost).toBeLessThanOrEqual(60);
  expect(night.held).toBe(night.fieldStar && night.downed.length === 0);
  expect(watched(21, 4)).toEqual(night);
});

/** Section 5's target: of ten ordinary nights none is held at round 17 and at least this many at round 21. */
const HELD_LATE = 4;
/**
 * The one night held at round 17. Its swarm costs five crops where the Field star forgives six of 60, with everything the pair can own by
 * then from three scarecrow turrets and a mortar turret up, so neither a price nor a round of sale undoes it; and a swarm has no bold slugs.
 */
const HELD_EARLY = 8;
const heldOf = (round: number, seeds: readonly number[], wallHp: number): readonly number[] => seeds.filter((seed) => watched(round, seed, wallHp).held);

describe.each(WALLS)("with walls of %i health", (wallHp) => {
  // The nights that count toward the target, so the suite need not play all ten. If one falls, the whole ten below decide.
  test("the four nights that a farm of round 21 holds are not held at round 17, but for one", { timeout: 300_000 }, () => {
    const held = [5, 7, 8, 9];

    expect(heldOf(21, held, wallHp)).toEqual(held);
    expect(heldOf(17, held.filter((seed) => seed !== HELD_EARLY), wallHp)).toEqual([]);
  });

  // Missed by one night. Marked as failing, not loosened, so the day it is met this test says so.
  test.fails("no night is held at round 17", { timeout: 120_000 }, () => {
    expect(heldOf(17, [HELD_EARLY], wallHp)).toEqual([]);
  });

  test.runIf(TABLE)("of the plan's ten nights one is held at round 17 and at least four at round 21", { timeout: 1_800_000 }, () => {
    const ten = Array.from({ length: 10 }, (_, index) => index + 1);

    expect(heldOf(17, ten, wallHp)).toEqual([HELD_EARLY]);
    expect(heldOf(21, ten, wallHp).length).toBeGreaterThanOrEqual(HELD_LATE);
  });
});

/** Ten seeds can be lucky, so the target is asked of forty as well, scattered over all a seed can be: four in ten held at round 21, one in fifteen at round 17. */
const FORTY = Array.from({ length: 40 }, (_, index) => (Math.imul(index + 1, 2_654_435_761) ^ 0x5bd1e995) >>> 0);

test.runIf(TABLE)("of forty other nights at most one in fifteen is held at round 17", { timeout: 1_800_000 }, () => {
  expect(heldOf(17, FORTY, WALL.hp).length).toBeLessThanOrEqual(FORTY.length / 15);
});

// Missed since phase 8: 11 of 40, where 17 were held before moles and harvester pests came. Two more scarecrow turrets would hold 18.
test.runIf(TABLE).fails("of forty other nights at least four in ten are held at round 21", { timeout: 1_800_000 }, () => {
  expect(heldOf(21, FORTY, WALL.hp).length).toBeGreaterThanOrEqual(FORTY.length * 0.4);
});

/** One line for a night, and one for all of a round. */
function lines(round: number, wallHp: number): readonly string[] {
  const nights = SEEDS.map((seed) => ({ seed, ways: waysOf(duskOf(watchedFarm(round), round, seed).tonight ?? { waves: [] }), ...watched(round, seed, wallHp) }));
  const each = nights.map(({ seed, kind, ways, lost, fieldStar, hpLost, downed, held }) =>
    `  seed ${seed}  ${kind.padEnd(6)} ${ways.join("+").padEnd(24)} lost ${String(lost).padStart(2)}  star ${fieldStar ? "yes" : "no "}  health ${String(Math.round(hpLost)).padStart(3)}  down ${downed.length}  ${held ? "HELD" : ""}`);
  const all = `round ${round}, walls of ${wallHp}: held ${nights.filter(({ held }) => held).length} of ${nights.length}, Field star ${nights.filter(({ fieldStar }) => fieldStar).length}, nobody down ${nights.filter(({ downed }) => downed.length === 0).length}, crops lost ${mean(nights.map(({ lost }) => lost)).toFixed(1)}, health lost ${mean(nights.map(({ hpLost }) => hpLost)).toFixed(0)}`;
  return [all, ...each];
}

test.runIf(TABLE)("the table of watched nights is written out", { timeout: 1_800_000 }, () => {
  writeFileSync(TABLE ?? "", ROUNDS.flatMap((round) => WALLS.flatMap((wallHp) => lines(round, wallHp))).join("\n") + "\n");
});
