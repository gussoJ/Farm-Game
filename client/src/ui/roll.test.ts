import { expect, test } from "vitest";
import { STAMINA } from "../../../shared/tuning";
import { rollRecovery } from "./roll";

test("the stamina share shows while stamina is not full", () => {
  expect(rollRecovery({ stamina: 0 })).toBe(0);
  expect(rollRecovery({ stamina: STAMINA.max * 0.75 })).toBeCloseTo(0.75);
  expect(rollRecovery({ stamina: STAMINA.max })).toBeNull();
});
