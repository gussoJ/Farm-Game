// Mushrooms in the air between two players. The rules put a thrown one where it lands at once; here it is seen on its way there.
import { distance, type Point } from "../../../shared/state";
import { MUSHROOMS } from "../../../shared/tuning";

/** Meters over the ground it leaves the hand and passes the top of its arc, and how often it turns over on the way. */
const HAND = 1;
const ARC = 1.5;
const TURNS = 1.25;
/** Closer than this, two spots are the same one, in meters. */
const SAME = 0.05;

interface Toss {
  readonly from: Point;
  readonly to: Point;
  readonly age: number;
}

/** Where a mushroom is on its way: `up` in meters, `turn` in radians. */
export interface Aloft extends Point {
  readonly up: number;
  readonly turn: number;
}

export function createTosses(onLanding: (at: Point) => void, onWay: (at: Aloft, seconds: number) => void = () => undefined) {
  let tosses: readonly Toss[] = [];
  return {
    add(from: Point, to: Point): void {
      tosses = [...tosses.filter((each) => distance(each.to, to) > SAME), { from, to, age: 0 }];
    },
    update(seconds: number): void {
      if (tosses.length === 0) return;
      const older = tosses.map((toss) => ({ ...toss, age: toss.age + seconds }));
      for (const { to, age } of older) if (age >= MUSHROOMS.seconds) onLanding(to);
      tosses = older.filter(({ age }) => age < MUSHROOMS.seconds);
      for (const { to } of tosses) {
        const at = this.aloft(to);
        if (at) onWay(at, seconds);
      }
    },
    /** Where the mushroom that will lie at `spot` is now, or null once it does. Told by the spot, because a throw shown early has no lasting id. */
    aloft(spot: Point): Aloft | null {
      const toss = tosses.find(({ to }) => distance(to, spot) <= SAME);
      if (!toss) return null;
      const { from, to, age } = toss;
      const t = age / MUSHROOMS.seconds;
      return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t, up: HAND * (1 - t) + ARC * 4 * t * (1 - t), turn: TURNS * 2 * Math.PI * (1 - t) };
    },
    reset(): void {
      tosses = [];
    },
  };
}
