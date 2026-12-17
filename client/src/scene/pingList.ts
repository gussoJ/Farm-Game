import type { GameEvent, PingKind, Point, Slot } from "../../../shared/state";
import { SHOWN_MS } from "../ui/pings";

/** As long as the arrow at the edge of the screen, with the same rules, so both always mean the same ping. */
export const PING_SECONDS = SHOWN_MS / 1000;
/** How long it takes to fade away at the end. */
export const FADE_SECONDS = 0.4;

export interface Ping extends Point {
  readonly slot: Slot;
  readonly kind: PingKind;
  readonly id: number | null;
  readonly age: number;
}

type Pinged = Extract<GameEvent, { type: "pinged" }>;

/** A player means one thing at a time, so a new ping takes the place of their last one. */
export function addPing(pings: readonly Ping[], { slot, kind, id, x, z }: Pinged): readonly Ping[] {
  return [...pings.filter((each) => each.slot !== slot), { slot, kind, id, x, z, age: 0 }];
}

/** Lets time pass. A ping on an enemy goes where the enemy goes, and stays at its last place once it is gone. */
export function movePings(pings: readonly Ping[], enemyAt: (id: number) => Point | null, seconds: number): readonly Ping[] {
  if (pings.length === 0) return pings;
  return pings
    .map((ping): Ping => {
      const age = ping.age + seconds;
      const enemy = ping.kind === "enemy" && ping.id !== null ? enemyAt(ping.id) : null;
      return enemy ? { ...ping, age, x: enemy.x, z: enemy.z } : { ...ping, age };
    })
    .filter(({ age }) => age < PING_SECONDS);
}
