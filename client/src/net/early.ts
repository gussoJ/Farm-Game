import { type Action, applyAction } from "../../../shared/actions";
import type { View } from "../../../shared/snapshot";
import { type GameEvent, type Player, type Point, seatFarm, type World } from "../../../shared/state";
import { worldOf } from "./farmClient";

/**
 * How long to believe in an action the server has not answered, in milliseconds. Too short and a slow answer shows twice.
 * Too long and something the server refused lingers on screen.
 */
const WAIT_MS = { least: 1000, most: 4000 } as const;
/** How many round trips an answer may take. */
const WAIT_PINGS = 4;
/**
 * Work held for, such as chopping, is believed for a shorter time: a refusal (a partner took the board first) is
 * otherwise shown as progress the server does not have. In milliseconds, and round trips.
 */
const STARTED_MS = { least: 300, most: 1000 } as const;
const STARTED_PINGS = 2;

interface Guess {
  readonly action: Action;
  readonly event: GameEvent;
  /** Where the player stood, so walking on does not undo the guess. */
  readonly at: Point;
  readonly madeAt: number;
}

/** Work that goes on for as long as the key is held: chopping, mending a wall, helping a partner up. It causes no event when it starts. */
const isBusy = (player: Player | undefined): boolean => player !== undefined && (player.chopping !== null || player.repairing !== null || player.reviving);
const ownIn = ({ players }: { readonly players: readonly Player[] }, slot: Player["slot"]) => players.find((each) => each.slot === slot);

function isSame(a: GameEvent | undefined, b: GameEvent): boolean {
  if (a?.type !== b.type) return false;
  if ("slot" in a && "slot" in b && a.slot !== b.slot) return false;
  if ("stove" in a && "stove" in b && a.stove !== b.stove) return false;
  return !("tile" in a && "tile" in b) || a.tile === b.tile;
}

function moveTo(world: World, slot: Player["slot"], { x, z }: Point): World {
  return { ...world, players: world.players.map((each) => (each.slot === slot ? { ...each, x, z } : each)) };
}

/**
 * Shows a player's own actions before the server's answer, by asking the shared rules what they will do.
 * The server stays in charge: what it refuses is dropped again. `ping` is the round trip in milliseconds, if known.
 */
export function createEarly(ping: () => number | null = () => null) {
  let guesses: readonly Guess[] = [];
  /** The key went down to start such work, and the server has not said so yet. */
  let started: Omit<Guess, "event"> | null = null;
  const forgetOld = (now: number) => {
    const wait = Math.min(WAIT_MS.most, Math.max(WAIT_MS.least, (ping() ?? WAIT_MS.most) * WAIT_PINGS));
    if (guesses.some(({ madeAt }) => now - madeAt > wait)) guesses = guesses.filter(({ madeAt }) => now - madeAt <= wait);
    const startedWait = Math.min(STARTED_MS.most, Math.max(STARTED_MS.least, (ping() ?? STARTED_MS.most) * STARTED_PINGS));
    if (started && now - started.madeAt > startedWait) started = null;
  };

  /** Does every unanswered action on top of what the server last said. The view holds the player's own kit in the first seat's place, so it is turned back for the rules. */
  function replay(view: View, self: Player): World {
    return guesses.reduce((world, { action, event, at }) => {
      const next = applyAction(moveTo(world, self.slot, at), self.slot, action);
      // Something else happened there in the meantime, so the server's word counts.
      return event.type === "shot" || isSame(next.events.at(-1), event) ? next : world;
    }, worldOf(seatFarm(view, self.slot)));
  }

  return {
    /** Call when sending an action. Returns what it will cause, to be shown now, if anything. */
    foresee(view: View, self: Player, action: Action, now: number): GameEvent | null {
      forgetOld(now);
      const before = moveTo(replay(view, self), self.slot, self);
      const after = applyAction(before, self.slot, action);
      if (action.type === "interact") {
        const isStarting = action.down && !isBusy(ownIn(before, self.slot)) && isBusy(ownIn(after, self.slot));
        started = isStarting ? { action, at: { x: self.x, z: self.z }, madeAt: now } : null;
      }
      const caused = after.events.length > before.events.length ? after.events.at(-1) : undefined;
      if (!caused) return null;
      guesses = [...guesses, { action, event: caused, at: { x: self.x, z: self.z }, madeAt: now }];
      return caused;
    },

    /** A shot the player's own trigger already showed. The server's copy of it is then not shown again. */
    fired(event: Extract<GameEvent, { type: "shot" }>, now: number): void {
      forgetOld(now);
      guesses = [...guesses, { action: { type: "shoot", down: true }, event, at: { x: event.x, z: event.z }, madeAt: now }];
    },

    /** True if this event from the server was already shown. Each one counts once. */
    confirm(event: GameEvent, now: number): boolean {
      forgetOld(now);
      const answered = guesses.find((guess) => isSame(event, guess.event));
      guesses = guesses.filter((guess) => guess !== answered);
      return answered !== undefined;
    },

    /** The farm with the player's own unanswered actions already done. */
    apply(view: View, self: Player, now: number): View {
      forgetOld(now);
      if (isBusy(self)) started = null;
      if (guesses.length === 0 && !started) return view;
      const replayed = replay(view, self);
      const working = started ? applyAction(moveTo(replayed, self.slot, started.at), self.slot, started.action) : replayed;
      const { farm, players } = moveTo(working, self.slot, self);
      return { ...view, ...seatFarm(farm, self.slot), players };
    },

    /** Needed on rejoining, when old actions will never be answered. */
    clear(): void {
      guesses = [];
      started = null;
    },
  };
}
