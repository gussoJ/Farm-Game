import type { Action } from "../../../shared/actions";
import { applyAction } from "../../../shared/actions";
import { NEW_BOOK } from "../../../shared/book";
import { applySnapshot, type View } from "../../../shared/snapshot";
import { type GameEvent, newFarm, type Player, seatFarm, type Slot, type World } from "../../../shared/state";
import { heatPot } from "../../../shared/tech";
import { PLAYER_SLOTS, QUIET_LIMIT_MS } from "../../../shared/tuning";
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
  /** The farm right now, with the clock and stoves running on between messages. */
  readonly view: () => View | null;
  readonly self: () => Player | undefined;
  readonly partner: () => Player | undefined;
}

const isRunning = ({ players, phase }: View): boolean => players.length === PLAYER_SLOTS.length && phase !== "morning";

/** The farm `seconds` after the last message. It stands still in the morning and while a player is missing. */
export function viewAfter(view: View, seconds: number): View {
  if (!isRunning(view)) return view;
  return {
    ...view,
    secondsLeft: Math.max(0, view.secondsLeft - seconds),
    stoves: view.stoves.map((pot) => pot && heatPot(pot, seconds, view)),
  };
}

/** Joins a farm and keeps a complete, current copy of it. */
export function joinFarm({ code, identity, create, onStatus, onView, onEvent, signal }: Options): FarmClient {
  let view: View | null = null;
  let slot: Slot | null = null;
  let timedAt = 0;
  /** When the connection was lost. The farm stands still here until the server is heard again. */
  let lostAt: number | null = null;

  const connection = connect({
    code,
    identity,
    create,
    quietLimit: () => (view && isRunning(view) ? QUIET_LIMIT_MS.running : QUIET_LIMIT_MS.standing),
    onStatus: (status) => {
      lostAt = status === "connected" ? null : (lostAt ?? performance.now());
      onStatus(status);
    },
    signal,
    onMessage: (message) => {
      if (message.type === "pong") return;
      if (message.type === "welcome") {
        slot = message.slot;
        // A server one release behind sends no book, and the morning sign must still draw.
        view = { ...message.view, book: (message.view as Partial<View>).book ?? NEW_BOOK };
        timedAt = performance.now();
        lostAt = null;
        onView?.(seatFarm(view, slot), true);
        return;
      }
      if (!view) return;
      view = applySnapshot(view, message);
      if (message.header) timedAt = performance.now();
      onView?.(seatFarm(view, slot ?? 0), false);
      for (const event of message.events ?? []) onEvent?.(event);
    },
  });

  // Readers on this side find the player's own weapons and ammunition where the first seat's are.
  const now = (): View | null => view && seatFarm(viewAfter(view, ((lostAt ?? performance.now()) - timedAt) / 1000), slot ?? 0);

  return {
    ...connection,
    view: now,
    self: () => view?.players.find((player) => player.slot === slot),
    partner: () => view?.players.find((player) => player.slot !== slot),
  };
}

/** Asks the shared rules whether an action would do anything, so prompts are honest and pointless messages are not sent. */
export function wouldWork(view: View, player: Player, action: Action): boolean {
  // The view is the player's own, and the rules turn the farm for the second seat themselves.
  const world = worldOf(seatFarm(view, player.slot));
  return applyAction(world, player.slot, action) !== world;
}

/** Fills in what clients are never told, so the shared rules can be asked about the farm as it looks from here. */
export function worldOf(view: View): World {
  return { farm: { ...BLANK_FARM, ...view }, players: view.players, shots: [], events: [] };
}
