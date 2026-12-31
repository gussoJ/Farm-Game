import { describe, expect, it } from "vitest";
import { viewOf } from "../../shared/snapshot";
import type { Point } from "../../shared/state";
import { canPlace } from "../../shared/structures";
import { aCrow, aSlug, playerIn, testWorld } from "../../shared/testWorld";
import { clampToOpen, ENTRANCES } from "../../shared/world";
import { REVIVE_SECONDS, SLUG } from "../../shared/tuning";
import { escape } from "./danger";
import type { Hands } from "./hands";
import { duskJob, nightJob, strafe } from "./night";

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

  it("goes for a crow carrying a crop off before a slug that is only on its way", () => {
    const farm = { phase: "night" as const, slugs: [aSlug({ id: 1, x: 5, z: 0 })], crows: [aCrow({ id: 2, x: -5, z: 0, act: "carry", loot: "carrot", full: true })] };
    const night = testWorld({ farm, one: { x: 0, z: 0 }, two: { x: 1, z: 5 } });

    expect(nightJob(viewOf(night, 0), playerIn(night, 0), playerIn(night, 1))?.key).toBe("shoot crow 2");
  });

  it("walks onto a mound close by to stomp it up, and shoots a mole that sits up blinking before a slug on its way", () => {
    const mole = (act: "tunnel" | "blink", x: number) => ({ id: 3, x, z: 0, hp: 50, maxHp: 50, act, since: 0, angle: 0, slowed: 0, bites: 0, goal: null });
    const jobFor = (moles: ReturnType<typeof mole>[]) => {
      const night = testWorld({ farm: { phase: "night", slugs: [aSlug({ id: 1, x: 5, z: 0 })], moles }, one: { x: 0, z: 0 }, two: { x: 1, z: 5 } });
      return nightJob(viewOf(night, 0), playerIn(night, 0), playerIn(night, 1))?.key;
    };

    expect(jobFor([mole("tunnel", 3)])).toBe("stomp 3");
    expect(jobFor([mole("tunnel", 9)])).toBe("shoot slug 1");
    expect(jobFor([mole("blink", -8)])).toBe("shoot mole 3");
  });

  it("swings the Pink Wobbler, standing, at what comes close to whoever carries it, and shoots at the rest", async () => {
    const taken: string[] = [];
    const follows: boolean[] = [];
    const hands = {
      take: (tool: string) => Promise.resolve(taken.push(tool) > 0),
      fire: (_spot: Point, _holdMs: number, follow?: unknown) => Promise.resolve(void follows.push(follow !== undefined)),
    } as unknown as Hands;
    const meets = async (x: number, wobbler: number) => {
      const night = testWorld({ farm: { phase: "night", slugs: [aSlug({ id: 1, x, z: 0 })], weapons: { crossbow: 0, mortar: 0, blunderbuss: 0, wobbler } }, one: { x: 0, z: 0 }, two: { x: 11, z: 11 } });
      await nightJob(viewOf(night, 0), playerIn(night, 0), playerIn(night, 1))?.act(hands, viewOf(night, 0));
    };

    await meets(2, 1);
    await meets(6, 1);
    await meets(2, 0);

    expect(taken).toEqual(["wobbler", "shooter", "shooter"]);
    expect(follows).toEqual([false, true, true]);
  });
});

describe("walking while shooting", () => {
  /** A slug hunting the first player, who stands at `at`. */
  const hunted = (slug: Point, at: Point = { x: 0, z: 0 }) => testWorld({ farm: { phase: "night", slugs: [aSlug({ id: 1, ...slug, foe: 0 })] }, one: at, two: { x: 20, z: 20 } });
  const wayFrom = (world: ReturnType<typeof hunted>, side: 1 | -1) => strafe(viewOf(world, 0), playerIn(world, 0), { x: 6, z: 0 }, side, []);

  it("goes round what hunts the player, either way", () => {
    const world = hunted({ x: 6, z: 0 });

    expect(wayFrom(world, 1)).toEqual({ x: 0, z: -1 });
    expect(wayFrom(world, -1)).toEqual({ x: 0, z: 1 });
  });

  it("backs off on the way round from one close enough to lunge", () => {
    expect(wayFrom(hunted({ x: SLUG.reach - 1, z: 0 }), 1)).toEqual({ x: -1, z: -1 });
  });

  it("goes round the other way at the edge of the farm", () => {
    const edge = clampToOpen({ x: -6, z: -99 });

    expect(wayFrom(hunted({ x: 0, z: edge.z }, edge), 1)).toEqual({ x: 0, z: 1 });
  });

  it("does not walk into an attack the player knows of", () => {
    const world = hunted({ x: 6, z: 0 });
    // Somebody else's slug lunges past on the side the player was going.
    const passing = viewOf(testWorld({ farm: { phase: "night", slugs: [aSlug({ id: 2, x: -3, z: -1.6, act: "windup", angle: 0 })] } }), 0);
    const known = [{ key: "slug 2", wayOut: (self: Point) => escape(passing, self) }];

    expect(strafe(viewOf(world, 0), playerIn(world, 0), { x: 6, z: 0 }, 1, known)).toEqual({ x: 0, z: 1 });
  });
});
