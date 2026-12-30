/** How often a second the rod swings back and forth, how quickly that dies out, and how much of each turn of the hand its end misses. */
const RUBBER = { hertz: 3.6, damping: 0.16, lag: 0.85 } as const;
/** The furthest it bends, in radians from its foot to its end. */
const MOST = 1.3;
/** Longest step of the sum, in seconds, so it stays true on a slow screen. */
const STEP = 1 / 240;

/** A rubber rod held at one end: its free end lags behind the hand, whips past it and shivers out. Only for the picture. */
export function createWobble() {
  const rate = 2 * Math.PI * RUBBER.hertz;
  let bend = 0;
  let speed = 0;
  return {
    /** One frame on, after the hand turned by `turned` radians. Returns how far the rod is bent now, the other way from the turn. */
    step(turned: number, seconds: number): number {
      const steps = Math.max(1, Math.ceil(seconds / STEP));
      for (let each = 0; each < steps; each += 1) {
        const part = seconds / steps;
        speed -= (rate * rate * bend + 2 * RUBBER.damping * rate * speed) * part;
        bend += speed * part - (turned * RUBBER.lag) / steps;
        if (Math.abs(bend) <= MOST) continue;
        bend = Math.sign(bend) * MOST;
        speed = 0;
      }
      return bend;
    },
    /** Sets it shivering by itself, as when it lands. */
    flick(push: number): void {
      speed += push;
    },
  };
}

export type Wobble = ReturnType<typeof createWobble>;
