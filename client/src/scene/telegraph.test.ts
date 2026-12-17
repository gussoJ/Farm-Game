import { describe, expect, test } from "vitest";
import { CROW_ATTACK, SLUG_ATTACK } from "./attacks";
import { crowWarning, slugWarning } from "./telegraph";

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
