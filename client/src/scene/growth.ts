import type { shapeOf } from "../../../shared/skills";

/** How wide and how tall a farmer is drawn, as shares of the usual. */
export type Shape = ReturnType<typeof shapeOf>;

/** Seconds a farmer takes to grow into a changed tree. */
const GROW_SECONDS = 0.5;

const ease = (t: number): number => t * t * (3 - 2 * t);
const between = (from: Shape, to: Shape, t: number): Shape => ({ wide: from.wide + (to.wide - from.wide) * t, tall: from.tall + (to.tall - from.tall) * t });
const isSame = (one: Shape, other: Shape): boolean => one.wide === other.wide && one.tall === other.tall;

/** Eases a farmer from one body to the next. */
export function createGrowth() {
  let from: Shape | null = null;
  let to: Shape = { wide: 1, tall: 1 };
  let share = 1;
  const now = (): Shape => (from === null || share >= 1 ? to : between(from, to, ease(share)));
  return {
    /** The body to draw this frame. The first is there at once, as is every one with motion turned down; null keeps the last. */
    step(shape: Shape | null, seconds: number, isCalm: boolean): Shape {
      if (shape && !isSame(shape, to)) {
        const start = from === null || isCalm ? null : now();
        [from, to, share] = [start ?? shape, shape, start ? 0 : 1];
      } else if (shape) from ??= shape;
      // Sums of frames fall a hair short of the whole.
      share = Math.min(1, share + seconds / GROW_SECONDS + Number.EPSILON);
      return now();
    },
    /** Forgets the way here, for a farmer who was away. */
    reset(): void {
      from = null;
    },
  };
}
