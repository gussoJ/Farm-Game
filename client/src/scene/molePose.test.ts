import { describe, expect, test } from "vitest";
import { MOLE } from "../../../shared/tuning";
import { molePose } from "./molePose";

const during = (act: "blink" | "rise" | "bite" | "dive", seconds: number) => Array.from({ length: 60 }, (_, index) => molePose(act, (index / 59) * seconds));

describe("the mole's picture", () => {
  test("is out of sight in the tunnel, comes up while it rises and is down again after its dive", () => {
    expect(molePose("tunnel", 3).up).toBe(0);
    expect(molePose("rise", 0).up).toBe(0);
    expect(molePose("rise", MOLE.riseSeconds).up).toBeCloseTo(1);
    expect(molePose("dive", MOLE.diveSeconds).up).toBeCloseTo(0);
  });

  test("blinks three times with shining eyes, and only while the rules call it blinking", () => {
    const frames = during("blink", MOLE.blinkSeconds);
    const shutting = frames.filter(({ shut }, index) => shut === 1 && frames[index - 1]?.shut === 0);

    expect(shutting).toHaveLength(3);
    expect(frames.every(({ glow }) => glow === 1)).toBe(true);
    expect([...during("rise", MOLE.riseSeconds), ...during("bite", MOLE.biteSeconds)].every(({ glow }) => glow === 0)).toBe(true);
  });

  test("leans back and trembles before it snaps forward, so the bite is seen coming", () => {
    const before = molePose("blink", MOLE.blinkSeconds - 0.01);

    expect(before.shiver).toBeGreaterThan(0.9);
    expect(before.pitch).toBeGreaterThan(molePose("blink", 0.5).pitch);
    expect(before.shut).toBe(0);
    expect(molePose("bite", 0.1).reach).toBeGreaterThan(0.3);
  });
});
