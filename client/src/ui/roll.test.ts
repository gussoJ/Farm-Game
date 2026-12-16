import { expect, test } from "vitest";
import { ROLL } from "../../../shared/tuning";
import { rollRecovery } from "./roll";

test("recovery runs from nothing right after a roll to nothing to show once the next one is possible", () => {
  expect(rollRecovery({ rollCooldown: ROLL.cooldown })).toBe(0);
  expect(rollRecovery({ rollCooldown: ROLL.cooldown / 4 })).toBeCloseTo(0.75);
  expect(rollRecovery({ rollCooldown: 0 })).toBeNull();
});
