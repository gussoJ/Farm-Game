import { describe, expect, test } from "vitest";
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
