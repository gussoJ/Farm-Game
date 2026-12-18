import { describe, expect, test } from "vitest";
import { CROW_ATTACK, SLUG_ATTACK } from "./attacks";
import { BEETLE_ATTACK, NO_PHASE2, type Phase2State } from "./phase2";
import { createTelegraphs, crowWarning, slugWarning } from "./telegraph";

describe("slugWarning", () => {
  test("fills up through the windup and is full as the lunge begins", () => {
    expect(slugWarning("windup", 0)?.fill).toBe(0);
    expect(slugWarning("windup", SLUG_ATTACK.windup / 2)?.fill).toBeCloseTo(0.5);
    expect(slugWarning("lunge", 0)?.fill).toBe(1);
  });

  test("fades out over the lunge and is gone for other acts", () => {
    expect(slugWarning("lunge", SLUG_ATTACK.lunge)?.strength ?? 0).toBeLessThan(0.05);
    expect(slugWarning("crawl", 0)).toBeNull();
    expect(slugWarning("recover", 0)).toBeNull();
  });
});

describe("crowWarning", () => {
  test("fills up while the crow marks its crop, and stays full during the dive", () => {
    expect(crowWarning("mark", CROW_ATTACK.mark / 2)?.fill).toBeCloseTo(0.5);
    expect(crowWarning("dive", 0.1)?.fill).toBe(1);
    expect(crowWarning("circle", 0)).toBeNull();
  });
});

describe("a warning's clock", () => {
  const scraping = (since: number): Phase2State => ({ ...NO_PHASE2, beetles: [{ id: 1, x: 0, z: 0, angle: 0, hp: 1, maxHp: 1, poise: 1, maxPoise: 1, elite: false, act: "scrape", since }] });
  const fillOf = (telegraphs: ReturnType<typeof createTelegraphs>) => telegraphs.mesh.geometry.getAttribute("look").getX(0);

  test("runs on with the frames between two words from the rules", () => {
    const telegraphs = createTelegraphs();

    telegraphs.update([], [], 0, scraping(0.2));
    telegraphs.update([], [], 0.05, scraping(0.2));

    expect(fillOf(telegraphs)).toBeCloseTo(0.25 / BEETLE_ATTACK.scrape);
  });

  test("never runs behind the rules: after a frame too long to count in full, the lane is as full as the charge is near", () => {
    const telegraphs = createTelegraphs();

    telegraphs.update([], [], 0, scraping(0));
    telegraphs.update([], [], 0.1, scraping(0.3));

    expect(fillOf(telegraphs)).toBeCloseTo(0.3 / BEETLE_ATTACK.scrape);
  });
});
