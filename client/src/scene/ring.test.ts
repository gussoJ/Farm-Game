import { describe, expect, test } from "vitest";
import { COOK_SECONDS, DONE_SECONDS, WARNING_SECONDS } from "../../../shared/tuning";
import { potRing } from "./ring";

describe("the ring above a stove", () => {
  test("fills evenly while the dish cooks", () => {
    expect(potRing(0)).toEqual({ fill: 0, look: "busy" });
    expect(potRing(COOK_SECONDS / 2)).toEqual({ fill: 0.5, look: "busy" });
  });

  test("is full and done from the moment the dish can be taken", () => {
    expect(potRing(COOK_SECONDS)).toEqual({ fill: 1, look: "done" });
    expect(potRing(COOK_SECONDS + DONE_SECONDS - 0.01)).toEqual({ fill: 1, look: "done" });
  });

  test("warns until the dish burns", () => {
    expect(potRing(COOK_SECONDS + DONE_SECONDS)?.look).toBe("warning");
    expect(potRing(COOK_SECONDS + DONE_SECONDS + WARNING_SECONDS - 0.01)?.look).toBe("warning");
  });

  test("is gone once the dish is burnt", () => {
    expect(potRing(COOK_SECONDS + DONE_SECONDS + WARNING_SECONDS)).toBeNull();
  });
});
