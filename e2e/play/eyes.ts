// What the player knows of the farm: the server's own messages to its page, merged as the client merges them.
import type { Page, WebSocket } from "@playwright/test";
import type { ServerMessage } from "../../shared/protocol";
import { applySnapshot, type View } from "../../shared/snapshot";
import { type GameEvent, type Player, seatFarm, type Slot } from "../../shared/state";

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
  /** The game lost its server and did not get it back. */
  readonly closed: () => boolean;
  /** Times the connection dropped, whether or not it came back. */
  readonly drops: () => number;
}

/** Events older than this are dropped, in ms. Nothing looks further back. */
const KEEP_MS = 10_000;
/** The client tries again by itself; a connection gone this long is gone, in ms. */
const RECONNECT_MS = 20_000;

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
  /** When the socket last closed with no welcome on a new one since, in ms. */
  let closedAt: number | null = null;
  let drops = 0;
  let seen: Seen[] = [];
  let mine: WebSocket | null = null;
  page.on("websocket", (ws) => {
    ws.on("framereceived", ({ payload }) => {
      const message = parse(payload);
      // The first welcome is the player's own. A bot partner in the same page gets the other seat; a reconnect gets the same one.
      if (message?.type === "welcome" && (slot === null || message.slot === slot)) {
        mine = ws;
        closedAt = null;
        view = message.view;
        slot = message.slot;
      } else if (message?.type === "snapshot" && view && ws === mine) {
        view = applySnapshot(view, message);
        const now = Date.now();
        seen = [...seen.filter(({ at }) => now - at < KEEP_MS), ...(message.events ?? []).map((event) => ({ at: now, event }))];
      }
    });
    ws.on("close", () => {
      if (ws !== mine) return;
      closedAt = Date.now();
      drops += 1;
    });
  });
  return {
    // The server sends both seats' kits; the player's own goes where the game's own client puts it.
    view: () => view && seatFarm(view, slot ?? 0),
    me: () => view?.players.find((each) => each.slot === slot),
    partner: () => view?.players.find((each) => each.slot !== slot),
    events: (since) => seen.filter(({ at }) => at > since),
    closed: () => closedAt !== null && Date.now() - closedAt > RECONNECT_MS,
    drops: () => drops,
  };
}
