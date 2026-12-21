import { expect, test } from "vitest";
import { SPITTER } from "../../../shared/tuning";
import { PATCH_RIM, patchWidth } from "./lobs";

const spit = { radius: SPITTER.globRadius, seconds: SPITTER.puddleSeconds };

test("a puddle's rim lies where the rules begin to slow, from the moment it lands", () => {
  const pulp = { radius: 2.2, seconds: 4 };

  expect((patchWidth({ ...spit, since: 0 }) / 2) * PATCH_RIM).toBeCloseTo(spit.radius);
  expect((patchWidth({ ...pulp, since: 0 }) / 2) * PATCH_RIM).toBeCloseTo(pulp.radius);
});

test("a puddle keeps its size until it shrinks away as it dries", () => {
  const full = patchWidth({ ...spit, since: 0 });

  expect(patchWidth({ ...spit, since: spit.seconds / 2 })).toBe(full);
  expect(patchWidth({ ...spit, since: spit.seconds - 0.05 })).toBeLessThan(full);
});
