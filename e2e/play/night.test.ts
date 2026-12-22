import { describe, expect, it } from "vitest";
import { viewOf } from "../../shared/snapshot";
import type { Point } from "../../shared/state";
import { canPlace } from "../../shared/structures";
import { playerIn, testWorld } from "../../shared/testWorld";
import { ENTRANCES } from "../../shared/world";
import { REVIVE_SECONDS } from "../../shared/tuning";
import type { Hands } from "./hands";
import { duskJob, nightJob } from "./night";

/** Where a walk to `to` may stop: there, or anywhere on the ring `near` meters around it. */
const stops = (to: Point, near: number): readonly Point[] => [
  to,
  ...Array.from({ length: 12 }, (_, step) => ({ x: to.x + Math.cos((step * Math.PI) / 6) * near, z: to.z + Math.sin((step * Math.PI) / 6) * near })),
];

describe("play at dusk", () => {
  it("stops only where the game lets it build the wall, at every way in", () => {
    for (const way of ENTRANCES.filter(({ id }) => id !== "gate")) {
      const dusk = testWorld({ farm: { phase: "dusk", walls: 10 }, one: { x: 0, z: 0 } });
      const view = { ...viewOf(dusk, 0), night: { kind: "swarm", elite: null, waves: 1, next: 0, from: [way.id], ways: [way.id], warning: false, brings: [] } } as const;
      const job = duskJob(view, playerIn(dusk, 0), () => false);
      if (!job) throw new Error(`no wall job at ${way.id}`);
      const square = Number(job.key.split(" ")[2]);

      for (const stop of stops(job.to, job.near)) {
        const world = testWorld({ farm: { phase: "dusk", walls: 10 }, one: stop });
        expect(canPlace(world, playerIn(world, 0), "wall", square), `${way.id} from ${stop.x.toFixed(1)}, ${stop.z.toFixed(1)}`).toBe(true);
      }
    }
  });
});

describe("play at night", () => {
  it("holds E long enough to get a downed partner up, since letting go starts the revive over", async () => {
    const night = testWorld({ farm: { phase: "night" }, one: { x: 0, z: 0 }, two: { x: 1, z: 0, hp: 0 } });
    const held: number[] = [];
    const hands = { key: (_code: string, holdMs = 60) => Promise.resolve(void held.push(holdMs)) } as unknown as Hands;

    const job = nightJob(viewOf(night, 0), playerIn(night, 0), playerIn(night, 1));
    await job?.act(hands, viewOf(night, 0));

    expect(job?.key).toBe("revive");
    expect(held[0]).toBeGreaterThan(REVIVE_SECONDS * 1000);
  });
});
