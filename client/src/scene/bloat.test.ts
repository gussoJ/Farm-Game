import { describe, expect, test } from "vitest";
import { squareAt, squareCenter } from "../../../shared/world";
import { aStructure } from "../../../shared/testWorld";
import { BLOATED } from "../../../shared/tuning";
import { beatOf, bloatedPose, fuseOf, glowOf } from "./bloat";
import { slugPose } from "./slugPose";

const at = { x: 0, z: -6 };
const crawling = { ...at, act: "crawl", since: 0 } as const;
const swelling = (since: number) => ({ ...at, act: "windup", since }) as const;

describe("a bloated slug's glow", () => {
  test("quickens as it nears a player or a wall, and again all through its swell", () => {
    const wall = aStructure({ square: squareAt({ x: 3, z: -6 }) ?? 0 });
    const steps = [fuseOf(crawling, [{ x: 20, z: -6 }], []), fuseOf(crawling, [{ x: 6, z: -6 }], []), fuseOf(crawling, [{ x: 2, z: -6 }], []), fuseOf(swelling(0.3), [], []), fuseOf(swelling(BLOATED.swellSeconds), [], [])];

    expect(steps[0]).toBe(0);
    expect(steps[4]).toBe(1);
    expect(steps.map(beatOf)).toEqual(steps.map(beatOf).toSorted((a, b) => a - b));
    expect(new Set(steps).size).toBe(steps.length);
    expect(fuseOf(crawling, [], [wall])).toBeCloseTo(fuseOf(crawling, [{ x: squareCenter(wall.square).x - 0.7, z: at.z }], []), 1);
  });

  test("is calm with nobody and nothing about, and always between dark and full", () => {
    expect(fuseOf(crawling, [], [])).toBe(0);
    for (const fuse of [0, 0.5, 1]) for (const beats of [0, 0.25, 0.5]) expect(glowOf(fuse, beats)).toBeGreaterThan(0.25);
    expect(glowOf(1, 0.5)).toBe(1);
  });
});

test("a bloated slug swells from its plain size to its biggest by the moment it bursts, and else moves as a slug", () => {
  const [start, half, end] = [0, 0.5, 1].map((share) => bloatedPose("windup", BLOATED.swellSeconds * share, 0));

  expect(start).toMatchObject({ wide: 1, tall: 1, long: 1, shiver: 0 });
  expect(half?.wide).toBeGreaterThan(1.2);
  expect(end?.wide).toBeGreaterThan(half?.wide ?? 9);
  expect(end?.shiver).toBe(1);
  expect(bloatedPose("crawl", 1, 1)).toEqual(slugPose("crawl", 1, 1));
});
