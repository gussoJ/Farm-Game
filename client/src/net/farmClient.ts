import type { Action } from "../../../shared/actions";
import { applyAction } from "../../../shared/actions";
import { NEW_BOOK } from "../../../shared/book";
import { pointsOf, type Tree } from "../../../shared/skills";
import { applySnapshot, type View } from "../../../shared/snapshot";
import { skillsMessage } from "../../../shared/spending";
import { type GameEvent, newFarm, PHASE_16_START, PHASE_8_START, type Player, seatFarm, type Slot, type World } from "../../../shared/state";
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

/** What both seats have bought, and the points each has in all: `points - costOf(own)` are still to spend. */
export interface Skills {
  readonly own: Tree;
  readonly partners: Tree;
  readonly points: number;
}

export interface FarmClient extends Connection {
  /** The farm right now, with the clock and stoves running on between messages. */
  readonly view: () => View | null;
  readonly self: () => Player | undefined;
  readonly partner: () => Player | undefined;
  /** Null on a server one release behind, which has no trees: then nothing about skills may be offered. */
  readonly skills: () => Skills | null;
  /** Sends the player's whole tree, if the rules would take it now. False if nothing was sent. */
  readonly spend: (tree: Tree) => boolean;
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
  let hasTrees = false;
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
        const { book, skills } = message.view as Partial<View>;
        // A server one release behind sends no trees and would hang up on a message about them. The rest must still draw.
        hasTrees = skills !== undefined;
        // Nor does it know the lists of phase 8.
        view = { ...PHASE_8_START, ...message.view, book: book ?? NEW_BOOK, skills: skills ?? PHASE_16_START.skills };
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

  const self = (): Player | undefined => view?.players.find((player) => player.slot === slot);

  return {
    ...connection,
    view: now,
    self,
    partner: () => view?.players.find((player) => player.slot !== slot),
    skills: () => {
      const seated = hasTrees ? now() : null;
      return seated && { own: seated.skills[0], partners: seated.skills[1], points: pointsOf(seated.book) };
    },
    spend: (tree) => {
      const [seated, player, message] = [now(), self(), skillsMessage(tree)];
      if (!hasTrees || lostAt !== null || !seated || !player || !wouldWork(seated, player, message)) return false;
      connection.send(message);
      return true;
    },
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
