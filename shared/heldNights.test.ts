// The first numbers of docs/PHASE17.md, section 5: nights nobody fights, on the farm of heldFarm.ts. By itself this file plays
// a few nights to see that the measuring holds together. All of it, the plan's ten seeds for each round with plain walls and walls of 155,
// written to a file as a table:
//   HELD_TABLE=held.txt npx vitest run shared/heldNights.test.ts
// HELD_ROUNDS=15,16 and HELD_SEEDS=30 ask for other rounds and more seeds.
import { writeFileSync } from "node:fs";
import { expect, test } from "vitest";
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
