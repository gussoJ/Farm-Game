import type { Point } from "../../../shared/state";
import { TICK_HZ } from "../../../shared/tuning";

export interface Pose extends Point {
  readonly angle: number;
}

const MEMORY_TICKS = 40;

function turn(from: number, to: number, t: number): number {
  const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + difference * t;
}

/** Remembers where something was at each server tick, so it can be drawn moving smoothly between them. */
export function createTrack() {
  let poses: readonly { readonly tick: number; readonly pose: Pose }[] = [];
  return {
    push(tick: number, pose: Pose): void {
      const last = poses.at(-1);
      // Nothing is sent while something stands still, so fill in that it had not moved until just now.
      const waited = last && tick - last.tick > 1 ? [{ tick: tick - 1, pose: last.pose }] : [];
      poses = [...poses.filter((each) => tick - each.tick < MEMORY_TICKS), ...waited, { tick, pose }];
    },
    at(tick: number): Pose | undefined {
      const next = poses.findIndex((each) => each.tick >= tick);
      const after = poses[next];
      const before = poses[next - 1];
      if (!after) return poses.at(-1)?.pose;
      if (!before) return after.pose;
      const t = (tick - before.tick) / (after.tick - before.tick);
      return {
        x: before.pose.x + (after.pose.x - before.pose.x) * t,
        z: before.pose.z + (after.pose.z - before.pose.z) * t,
        angle: turn(before.pose.angle, after.pose.angle, t),
      };
    },
  };
}

export type Track = ReturnType<typeof createTrack>;

/** How quickly the clock follows a server that has slowed down, per message. */
const DRIFT = 0.02;

/** Estimates the server's current tick from when messages arrive. The fastest deliveries are the most honest. */
export function createServerClock() {
  let offset: number | null = null;
  const local = (now: number) => (now * TICK_HZ) / 1000;
  return {
    hear(tick: number, now: number): void {
      const observed = local(now) - tick;
      offset = offset === null || observed < offset ? observed : offset + (observed - offset) * DRIFT;
    },
    tickAt: (now: number): number => local(now) - (offset ?? 0),
    /** Forgets everything. Needed on rejoining, because a restarted server counts from zero. */
    restart: (): void => {
      offset = null;
    },
  };
}
