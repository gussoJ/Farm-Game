import { describe, expect, test } from "vitest";
import { BLOATED } from "../../../shared/tuning";
import { CROW_ATTACK } from "./attacks";
import type { CrowState } from "./crows";
import { BEETLE_ATTACK, NO_PHASE2, type Phase2State } from "./phase2";
import { createTelegraphs, crowWarning } from "./telegraph";

describe("crowWarning", () => {
  test("fills up while the crow marks its crop, and stays full during the dive", () => {
    expect(crowWarning("mark", CROW_ATTACK.mark / 2)?.fill).toBeCloseTo(0.5);
    expect(crowWarning("dive", 0.1)?.fill).toBe(1);
    expect(crowWarning("circle", 0)).toBeNull();
  });
});

describe("the warnings on the ground", () => {
  const marking: CrowState = { id: 2, x: 0, z: 0, height: 3, act: "mark", since: 0.3, target: 9, loot: null, full: false, slowed: false };

  test("show a line and a ring for a crow that marks its crop", () => {
    const telegraphs = createTelegraphs();

    telegraphs.update([marking], 0);

    expect(telegraphs.mesh.count).toBe(2);
    expect(telegraphs.mesh.visible).toBe(true);
  });

  test("show nothing while no crow, beetle or thrown thing is about to strike: a slug only rears up", () => {
    const telegraphs = createTelegraphs();

    telegraphs.update([{ ...marking, act: "circle", target: null }], 0);

    expect(telegraphs.mesh.count).toBe(0);
    expect(telegraphs.mesh.visible).toBe(false);
  });
});

describe("a warning's clock", () => {
  const scraping = (since: number): Phase2State => ({ ...NO_PHASE2, beetles: [{ id: 1, x: 0, z: 0, angle: 0, hp: 1, maxHp: 1, poise: 1, maxPoise: 1, elite: false, act: "scrape", since }] });
  const fillOf = (telegraphs: ReturnType<typeof createTelegraphs>) => telegraphs.mesh.geometry.getAttribute("look").getX(0);

  test("runs on with the frames between two words from the rules", () => {
    const telegraphs = createTelegraphs();

    telegraphs.update([], 0, scraping(0.2));
    telegraphs.update([], 0.05, scraping(0.2));

    expect(fillOf(telegraphs)).toBeCloseTo(0.25 / BEETLE_ATTACK.scrape);
  });

  test("never runs behind the rules: after a frame too long to count in full, the lane is as full as the charge is near", () => {
    const telegraphs = createTelegraphs();

    telegraphs.update([], 0, scraping(0));
    telegraphs.update([], 0.1, scraping(0.3));

    expect(fillOf(telegraphs)).toBeCloseTo(0.3 / BEETLE_ATTACK.scrape);
  });
});

describe("a bloated slug's ring", () => {
  const swelling = (since: number, more: object = {}) => [{ id: 5, x: 1, z: 2, act: "windup" as const, since, angle: 0, temper: "greedy" as const, full: false, slowed: false, bloated: true, ...more }];
  const look = (telegraphs: ReturnType<typeof createTelegraphs>) => telegraphs.mesh.geometry.getAttribute("look");

  test("is as wide as its burst, and full at the moment of it", () => {
    const telegraphs = createTelegraphs();

    telegraphs.update([], 0, undefined, swelling(BLOATED.swellSeconds / 2));
    const half = look(telegraphs).getX(0);
    telegraphs.update([], 0, undefined, swelling(BLOATED.swellSeconds));

    expect([half, look(telegraphs).getX(0), look(telegraphs).getY(0)]).toEqual([0.5, 1, BLOATED.radius * 2]);
  });

  test("shows whole for a moment where one was shot, though it never swelled, and is gone again", () => {
    const telegraphs = createTelegraphs();

    telegraphs.popped({ id: 5, x: 1, z: 2 });
    telegraphs.update([], 0.2);
    expect([telegraphs.mesh.count, look(telegraphs).getX(0), look(telegraphs).getY(0), look(telegraphs).getW(0)]).toEqual([1, 1, BLOATED.radius * 2, 1]);

    telegraphs.update([], 0.4);
    expect(telegraphs.mesh.count).toBe(0);
  });

  test("is not there while it crawls, nor for a slug that rears up, and waits while it is stunned", () => {
    const telegraphs = createTelegraphs();
    telegraphs.update([], 0, undefined, [...swelling(0, { act: "crawl" }), ...swelling(0.3, { id: 6, bloated: false })]);
    expect(telegraphs.mesh.count).toBe(0);

    telegraphs.update([], 0, undefined, swelling(0.3, { staggered: 1 }));
    telegraphs.update([], 0.5, undefined, swelling(0.3, { staggered: 0.5 }));
    expect(look(telegraphs).getX(0)).toBeCloseTo(0.3 / BLOATED.swellSeconds);
  });
});
