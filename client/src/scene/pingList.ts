import type { GameEvent, PingKind, Point, Slot } from "../../../shared/state";

/** How long a ping stays, and how long it takes to fade away at the end, in seconds. */
export const PING_SECONDS = 5;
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

/** Lets time pass. A ping on an enemy goes where the enemy goes, and fades once the enemy is gone. */
export function movePings(pings: readonly Ping[], enemyAt: (id: number) => Point | null, seconds: number): readonly Ping[] {
  if (pings.length === 0) return pings;
  return pings
    .map((ping): Ping => {
      const age = ping.age + seconds;
      if (ping.kind !== "enemy" || ping.id === null) return { ...ping, age };
      const enemy = enemyAt(ping.id);
      if (!enemy) return { ...ping, age: Math.max(age, PING_SECONDS - FADE_SECONDS) };
      return { ...ping, age, x: enemy.x, z: enemy.z };
    })
    .filter(({ age }) => age < PING_SECONDS);
}
