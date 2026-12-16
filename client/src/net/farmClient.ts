import type { Action } from "../../../shared/actions";
import { applyAction } from "../../../shared/actions";
import { applySnapshot, type View } from "../../../shared/snapshot";
import { type GameEvent, newFarm, type Player, type Slot } from "../../../shared/state";
import { PLAYER_SLOTS } from "../../../shared/tuning";
import { connect, type Connection, type Identity, type Status } from "./connection";

interface Options {
  readonly code: string;
  readonly identity: Identity;
  readonly create: boolean;
  readonly onStatus: (status: Status) => void;
  /** Called on joining and after every change, with the whole up-to-date farm. */
  readonly onView?: (view: View, joined: boolean) => void;
  readonly onEvent?: (event: GameEvent) => void;
  /** Leaves the farm. */
  readonly signal: AbortSignal;
}

export interface FarmClient extends Connection {
  readonly view: () => View | null;
  readonly self: () => Player | undefined;
  readonly partner: () => Player | undefined;
  /** Seconds left in the phase right now. */
  readonly secondsLeft: () => number;
}

/** Joins a farm and keeps a complete, current copy of it. */
export function joinFarm({ code, identity, create, onStatus, onView, onEvent, signal }: Options): FarmClient {
  let view: View | null = null;
  let slot: Slot | null = null;
  let timedAt = 0;

  const connection = connect({
    code,
    identity,
    create,
    onStatus,
    signal,
    onMessage: (message) => {
      if (message.type === "pong") return;
      if (message.type === "welcome") {
        ({ slot, view } = message);
        timedAt = performance.now();
        onView?.(view, true);
        return;
      }
      if (!view) return;
      view = applySnapshot(view, message);
      if (message.header) timedAt = performance.now();
      onView?.(view, false);
      for (const event of message.events ?? []) onEvent?.(event);
    },
  });

  return {
    ...connection,
    view: () => view,
    self: () => view?.players.find((player) => player.slot === slot),
    partner: () => view?.players.find((player) => player.slot !== slot),
    secondsLeft: () => {
      if (!view) return 0;
      const running = view.players.length === PLAYER_SLOTS.length && view.phase !== "morning";
      return running ? Math.max(0, view.secondsLeft - (performance.now() - timedAt) / 1000) : view.secondsLeft;
    },
  };
}

/** Asks the shared rules whether an action would do anything, so prompts are honest and pointless messages are not sent. */
export function wouldWork(view: View, player: Player, action: Action): boolean {
  const world = { farm: { ...newFarm(0), ...view }, players: view.players, shots: [], events: [] };
  return applyAction(world, player.slot, action) !== world;
}
