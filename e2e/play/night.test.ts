import { describe, expect, it } from "vitest";
import { viewOf } from "../../shared/snapshot";
import { distance } from "../../shared/state";
import { playerIn, testWorld } from "../../shared/testWorld";
import { BUILD_REACH } from "../../shared/tuning";
import { ENTRANCES, squareCenter } from "../../shared/world";
import { duskJob } from "./night";

describe("play at dusk", () => {
  it("builds each wall from where it can reach it, at every way in", () => {
    const ways = ENTRANCES.filter(({ id }) => id !== "gate");
    for (const way of ways) {
      const world = testWorld({ farm: { phase: "dusk", walls: 10 }, one: { x: 0, z: 0 } });
      const view = { ...viewOf(world, 0), night: { kind: "swarm", elite: null, waves: 1, next: 0, from: [way.id], ways: [way.id], warning: false, brings: [] } } as const;
      const job = duskJob(view, playerIn(world, 0), () => false);
      const square = Number(job?.key.split(" ")[2]);

      expect(job && distance(job.to, squareCenter(square)) + job.near).toBeLessThanOrEqual(BUILD_REACH);
    }
  });
});
