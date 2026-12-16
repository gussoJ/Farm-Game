import type { Action } from "../../../shared/actions";
import { applyAction } from "../../../shared/actions";
import { applySnapshot, type View } from "../../../shared/snapshot";
import { type GameEvent, newFarm, type Player, type Pot, type Slot, type World } from "../../../shared/state";
import { PLAYER_SLOTS } from "../../../shared/tuning";
import { connect, type Connection, type Identity, type Status } from "./connection";

const BLANK_FARM = newFarm(0);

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
  /** The stoves right now, with cooking times that keep counting between messages. */
  readonly stoves: () => readonly (Pot | null)[];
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

  /** Seconds of farm time since the last clock message. The farm stands still in the morning and without a partner. */
  const sinceTimed = ({ players, phase }: View): number => {
    const running = players.length === PLAYER_SLOTS.length && phase !== "morning";
    return running ? (performance.now() - timedAt) / 1000 : 0;
  };

  return {
    ...connection,
    view: () => view,
    self: () => view?.players.find((player) => player.slot === slot),
    partner: () => view?.players.find((player) => player.slot !== slot),
    secondsLeft: () => (view ? Math.max(0, view.secondsLeft - sinceTimed(view)) : 0),
    stoves: () => {
      if (!view) return [];
      const passed = sinceTimed(view);
      return view.stoves.map((pot) => pot && { ...pot, seconds: pot.seconds + passed });
    },
  };
}

/** Asks the shared rules whether an action would do anything, so prompts are honest and pointless messages are not sent. */
export function wouldWork(view: View, player: Player, action: Action): boolean {
  const world = worldOf(view);
  return applyAction(world, player.slot, action) !== world;
}

/** Fills in what clients are never told, so the shared rules can be asked about the farm as it looks from here. */
export function worldOf(view: View): World {
  return { farm: { ...BLANK_FARM, ...view }, players: view.players, shots: [], events: [] };
}
