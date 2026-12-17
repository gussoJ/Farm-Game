// What the player knows of the farm: the server's own messages to its page, merged as the client merges them.
import type { Page, WebSocket } from "@playwright/test";
import type { ServerMessage } from "../../shared/protocol";
import { applySnapshot, type View } from "../../shared/snapshot";
import type { GameEvent, Player, Slot } from "../../shared/state";

export interface Seen {
  readonly at: number;
  readonly event: GameEvent;
}

export interface Eyes {
  readonly view: () => View | null;
  readonly me: () => Player | undefined;
  readonly partner: () => Player | undefined;
  /** Events since `since`, in ms of Date.now(). */
  readonly events: (since: number) => readonly Seen[];
  readonly closed: () => boolean;
}

/** Events older than this are dropped, in ms. Nothing looks further back. */
const KEEP_MS = 10_000;

/** The game's messages; the dev server's own socket says other things. */
function parse(payload: string | Buffer): ServerMessage | null {
  try {
    return JSON.parse(String(payload)) as ServerMessage;
  } catch {
    return null;
  }
}

/** Watches the page's own game socket. */
export function watch(page: Page): Eyes {
  let view: View | null = null;
  let slot: Slot | null = null;
  let isClosed = false;
  let seen: Seen[] = [];
  let mine: WebSocket | null = null;
  page.on("websocket", (ws) => {
    ws.on("framereceived", ({ payload }) => {
      const message = parse(payload);
      // The first welcome is the player's own. A bot partner in the same page gets the other seat; a reconnect gets the same one.
      if (message?.type === "welcome" && (slot === null || message.slot === slot)) {
        mine = ws;
        view = message.view;
        slot = message.slot;
      } else if (message?.type === "snapshot" && view && ws === mine) {
        view = applySnapshot(view, message);
        const now = Date.now();
        seen = [...seen.filter(({ at }) => now - at < KEEP_MS), ...(message.events ?? []).map((event) => ({ at: now, event }))];
      }
    });
    ws.on("close", () => {
      if (ws === mine) isClosed = true;
    });
  });
  return {
    view: () => view,
    me: () => view?.players.find((each) => each.slot === slot),
    partner: () => view?.players.find((each) => each.slot !== slot),
    events: (since) => seen.filter(({ at }) => at > since),
    closed: () => isClosed,
  };
}
