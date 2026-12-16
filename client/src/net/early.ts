import { type Action, applyAction } from "../../../shared/actions";
import type { View } from "../../../shared/snapshot";
import type { GameEvent, Player, Point, World } from "../../../shared/state";
import { flightDistance, isWeapon } from "../../../shared/weapons";
import { worldOf } from "./farmClient";

/** How long to believe in an action the server has not answered, in milliseconds. Long enough for a bad connection, or it would show twice. */
const WAIT_MS = 4000;

interface Guess {
  readonly action: Action;
  readonly event: GameEvent;
  /** Where the player stood, so walking on does not undo the guess. */
  readonly at: Point;
  readonly madeAt: number;
}

function isSame(a: GameEvent | undefined, b: GameEvent): boolean {
  if (a?.type !== b.type || ("slot" in a && "slot" in b && a.slot !== b.slot)) return false;
  return !("tile" in a && "tile" in b) || a.tile === b.tile;
}

function moveTo(world: World, slot: Player["slot"], { x, z }: Point): World {
  return { ...world, players: world.players.map((each) => (each.slot === slot ? { ...each, x, z } : each)) };
}

/** The shot leaves on the server's next step, so it is not an event of the action itself. */
function firstShot(world: World, { slot }: Player, action: Action): GameEvent | undefined {
  const player = world.players.find((each) => each.slot === slot);
  if (action.type !== "shoot" || !player?.tapped || player.cooldown > 0 || !isWeapon(player.tool)) return undefined;
  const { tool: weapon, x, z, angle, aimDistance } = player;
  return { type: "shot", slot, weapon, x, z, angle, distance: flightDistance(weapon, aimDistance) };
}

/**
 * Shows a player's own actions before the server's answer, by asking the shared rules what they will do.
 * The server stays in charge: what it refuses is dropped again.
 */
export function createEarly() {
  let guesses: readonly Guess[] = [];
  const forgetOld = (now: number) => {
    if (guesses.some(({ madeAt }) => now - madeAt > WAIT_MS)) guesses = guesses.filter(({ madeAt }) => now - madeAt <= WAIT_MS);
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
      const before = replay(view, self);
      const after = applyAction(before, self.slot, action);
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
      if (guesses.length === 0) return view;
      const { farm, players } = moveTo(replay(view, self), self.slot, self);
      return { ...view, ...farm, players };
    },

    /** Needed on rejoining, when old actions will never be answered. */
    clear(): void {
      guesses = [];
    },
  };
}
