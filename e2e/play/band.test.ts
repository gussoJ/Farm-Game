// How much a night hurts, measured on the play script's pairs without a browser. The numbers are the band of docs/PHASE21.md,
// section 1, which takes the place of the health and "someone down" bands of docs/PHASE1.md, section 5; the crops-lost band of
// that section stays. An ordinary night is one without an elite. The few farms below keep this quick: a change to danger is
// judged on many, with BAND_FARMS=200 npx vitest run e2e/play/band.test.ts, which takes most of an hour.
import { beforeAll, describe, expect, test } from "vitest";
import { type NightResult, playNight } from "./headless";
import type { SkillLevel } from "./options";

const MANY = Number(process.env["BAND_FARMS"] ?? 0);
/** Farms by seed. A farm meets the same kind of night every round from the fourth, so the few have every kind once: raid, swarm, siege, pincer, hunt. */
const FARMS = MANY > 0 ? Array.from({ length: MANY }, (_, index) => index + 1) : [1, 2, 3, 6, 4];
/** Milliseconds a pair's nights may take on a busy machine. */
const SLOW = 600_000 * Math.max(1, MANY / 10);
const FULL_BAR = 100;

/** These rounds, or every round from the first to the last of them when there is time for many farms. */
const roundsOf = (few: readonly number[]) => (MANY > 0 ? Array.from({ length: Math.max(...few) - Math.min(...few) + 1 }, (_, index) => Math.min(...few) + index) : few);

async function nightsOf(level: SkillLevel, days: readonly number[]): Promise<readonly NightResult[]> {
  const nights: NightResult[] = [];
  for (const day of roundsOf(days)) for (const seed of FARMS) nights.push(await playNight(day, seed, level));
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
    nights = await nightsOf("average", [2, 4, 7, 9, 11, 13, 16, 18, 19]);
  }, SLOW);

  // This line and the two after it are not met yet: phase 21's second to fourth moves are not in.
  test.fails("loses between one and two full health bars between them on an ordinary night from round 5 on", () => {
    const health = mean(ordinary(rounds(nights, 5, 20)).map((each) => each.health));

    expect(health).toBeGreaterThanOrEqual(FULL_BAR);
    expect(health).toBeLessThanOrEqual(2 * FULL_BAR);
  });

  test.fails("has someone down on about one ordinary night in five around round 10", () => {
    expect(downOn(ordinary(rounds(nights, 9, 11)))).toBeGreaterThanOrEqual(0.1);
    expect(downOn(ordinary(rounds(nights, 9, 11)))).toBeLessThanOrEqual(0.3);
  });

  test.fails("has someone down on about one ordinary night in three around round 20", () => {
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

describe("a clumsy pair, which stands still to shoot", () => {
  let nights: readonly NightResult[] = [];
  beforeAll(async () => {
    nights = await nightsOf("clumsy", [6, 9, 12]);
  }, SLOW);

  test("has someone down on no more than every second night", () => {
    expect(downOn(nights)).toBeLessThanOrEqual(0.5);
  });

  test("loses no more than 8 crops a night up to round ten, and never more than 60% of the field", () => {
    expect(cropsLost(rounds(nights, 1, 10))).toBeLessThanOrEqual(8);
    for (const night of nights) expect(night.crops).toBeLessThanOrEqual(0.6 * night.planted);
  });
});
