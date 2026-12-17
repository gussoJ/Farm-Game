import { type Action, applyAction } from "../../../shared/actions";
import type { View } from "../../../shared/snapshot";
import type { GameEvent, Player, Point, World } from "../../../shared/state";
import { flightDistance, isWeapon } from "../../../shared/weapons";
import { worldOf } from "./farmClient";

/**
 * How long to believe in an action the server has not answered, in milliseconds. Too short and a slow answer shows twice.
 * Too long and something the server refused lingers on screen.
 */
const WAIT_MS = { least: 1000, most: 4000 } as const;
/** How many round trips an answer may take. */
const WAIT_PINGS = 4;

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

/** The shot leaves on the server's next step, so it is not an event of the action itself. */
function firstShot(world: World, { slot }: Player, action: Action): GameEvent | undefined {
  const player = ownIn(world, slot);
  if (action.type !== "shoot" || !player?.tapped || player.cooldown > 0 || !isWeapon(player.tool)) return undefined;
  const { tool: weapon, x, z, angle, aimDistance } = player;
  return { type: "shot", slot, weapon, x, z, angle, distance: flightDistance(weapon, aimDistance) };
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
    if (started && now - started.madeAt > wait) started = null;
  };

  /** Does every unanswered action on top of what the server last said. */
  function replay(view: View, self: Player): World {
    return guesses.reduce((world, { action, event, at }) => {
      const next = applyAction(moveTo(world, self.slot, at), self.slot, action);
      // Something else happened there in the meantime, so the server's word counts.
      return event.type === "shot" || isSame(next.events.at(-1), event) ? next : world;
    }, worldOf(view));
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
      const caused = after.events.length > before.events.length ? after.events.at(-1) : firstShot(after, self, action);
      const isSecondShot = caused?.type === "shot" && guesses.some(({ event }) => event.type === "shot");
      if (!caused || isSecondShot) return null;
      guesses = [...guesses, { action, event: caused, at: { x: self.x, z: self.z }, madeAt: now }];
      return caused;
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
      return { ...view, ...farm, players };
    },

    /** Needed on rejoining, when old actions will never be answered. */
    clear(): void {
      guesses = [];
      started = null;
    },
  };
}
