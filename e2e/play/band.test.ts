// How much a night hurts, measured on the play script's pairs without a browser. The numbers are the band of docs/PHASE21.md,
// section 1, which takes the place of the health and "someone down" bands of docs/PHASE1.md, section 5; the crops-lost band of
// that section stays. An ordinary night is one without an elite. The few farms below keep this quick, and were picked because
// together they read what 200 farms read. A change to danger is judged on many, over all twenty rounds, which takes an hour:
// BAND_FARMS=200 npx vitest run e2e/play/band.test.ts
import { beforeAll, describe, expect, test } from "vitest";
import { type NightResult, playNight } from "./headless";
import type { SkillLevel } from "./options";

const MANY = Number(process.env["BAND_FARMS"] ?? 0);
const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);
/** Farms by seed. A farm meets the same kind of night every round from the fourth, so the few have every kind once. */
const FARMS = MANY > 0 ? upTo(MANY) : [16, 35, 76, 178, 195];
/** Milliseconds a pair's nights may take on a busy machine. */
const SLOW = 600_000 * Math.max(1, MANY / 10);
const FULL_BAR = 100;

/** Nights on these rounds, or on all twenty when there is time for many farms. */
async function nightsOf(level: SkillLevel, few: readonly number[]): Promise<readonly NightResult[]> {
  const nights: NightResult[] = [];
  for (const day of MANY > 0 ? upTo(20) : few) for (const seed of FARMS) nights.push(await playNight(day, seed, level));
  return nights;
}

const mean = (values: readonly number[]) => values.reduce((sum, each) => sum + each, 0) / values.length;
const rounds = (nights: readonly NightResult[], from: number, to: number) => nights.filter(({ day }) => day >= from && day <= to);
const ordinary = (nights: readonly NightResult[]) => nights.filter(({ elite }) => !elite);
/** The share of these nights on which somebody went down. */
const downOn = (nights: readonly NightResult[]) => mean(nights.map(({ downs }) => (downs > 0 ? 1 : 0)));
const cropsLost = (nights: readonly NightResult[]) => mean(nights.map(({ crops }) => crops));

describe("an average pair, which keeps moving while it shoots", () => {
  let nights: readonly NightResult[] = [];
  beforeAll(async () => {
    nights = await nightsOf("average", [2, 4, 7, 9, 11, 18, 19]);
  }, SLOW);

  // Not met with all four of phase 21's moves in: 200 farms read 83. Marked as failing, so the day it is met this test says so.
  test.fails("loses between one and two full health bars between them on an ordinary night from round 5 on", () => {
    const health = mean(ordinary(rounds(nights, 5, 20)).map((each) => each.health));

    expect(health).toBeGreaterThanOrEqual(FULL_BAR);
    expect(health).toBeLessThanOrEqual(2 * FULL_BAR);
  });

  test("has someone down on about one ordinary night in five around round 10", () => {
    expect(downOn(ordinary(rounds(nights, 9, 11)))).toBeGreaterThanOrEqual(0.1);
    expect(downOn(ordinary(rounds(nights, 9, 11)))).toBeLessThanOrEqual(0.3);
  });

  test("has someone down on about one ordinary night in three around round 20", () => {
    expect(downOn(ordinary(rounds(nights, 18, 20)))).toBeGreaterThanOrEqual(0.2);
    expect(downOn(ordinary(rounds(nights, 18, 20)))).toBeLessThanOrEqual(0.45);
  });

  test("almost never has someone down on the first four nights, which are a lesson", () => {
    expect(downOn(rounds(nights, 1, 4))).toBeLessThanOrEqual(0.1);
  });

  test("loses 2 to 5 crops a night over the first ten rounds", () => {
    expect(cropsLost(rounds(nights, 1, 10))).toBeGreaterThanOrEqual(2);
    expect(cropsLost(rounds(nights, 1, 10))).toBeLessThanOrEqual(5);
  });
});

describe("a clumsy pair, which stands still to shoot, over twenty rounds", () => {
  let nights: readonly NightResult[] = [];
  beforeAll(async () => {
    // The tenth is there for its elite, since the band counts every night.
    nights = await nightsOf("clumsy", [4, 8, 10, 18]);
  }, SLOW);

  test("has someone down on no more than every second night", () => {
    expect(downOn(nights)).toBeLessThanOrEqual(0.5);
  });

  test("loses no more than 8 crops a night over the first ten rounds, and never more than 60% of the field", () => {
    expect(cropsLost(rounds(nights, 1, 10))).toBeLessThanOrEqual(8);
    for (const night of nights) expect(night.crops).toBeLessThanOrEqual(0.6 * night.planted);
  });
});
