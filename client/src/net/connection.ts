import {
  CLOSE_FARM_FULL,
  CLOSE_IDLE,
  CLOSE_NO_FARM,
  CLOSE_REPLACED,
  type ClientMessage,
  KNOWS,
  type ServerMessage,
} from "../../../shared/protocol";
import { HEARTBEAT_MS, RECONNECT_MAX_MS, RECONNECT_MIN_MS, STABLE_CONNECTION_MS } from "../../../shared/tuning";

export type Status = "connecting" | "connected" | "full" | "idle" | "missing" | "replaced";

export interface Identity {
  readonly token: string;
  readonly name: string;
  /** The look the browser keeps. Left out, the seat's own. */
  readonly look?: unknown;
}

interface Options {
  readonly code: string;
  readonly identity: Identity;
  /** Allows starting a farm that does not exist yet. */
  readonly create: boolean;
  readonly onMessage: (message: ServerMessage) => void;
  readonly onStatus: (status: Status) => void;
  /** How long the server may stay silent before something must be wrong, in milliseconds. */
  readonly quietLimit: () => number;
  /** Hangs up for good. */
  readonly signal: AbortSignal;
}

/** How often to check whether the server has gone silent, in milliseconds. */
const LISTEN_EVERY_MS = 500;

export interface Connection {
  /** Sends if connected. Anything sent while offline is dropped, because joining again resets it. */
  readonly send: (message: ClientMessage) => void;
  readonly sentCount: () => number;
  /** Round trip in milliseconds, or null before the first reply. */
  readonly ping: () => number | null;
}

/** Normal closure. Without a code, PartyServer never answers and the browser keeps the socket for a minute. */
const CLOSE_LEFT = 1000;

/** Why a connection ended for good. Anything else is worth another try. */
const FINAL: Readonly<Partial<Record<number, Status>>> = {
  [CLOSE_NO_FARM]: "missing",
  [CLOSE_REPLACED]: "replaced",
};

export function connect({ code, identity, create, onMessage, onStatus, quietLimit, signal }: Options): Connection {
  const server = import.meta.env.VITE_SERVER_URL;
  if (!server) throw new Error("VITE_SERVER_URL is not set, so there is no game server to join");

  let socket: WebSocket;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let joinedAt = Infinity;
  let sent = 0;
  let ping: number | null = null;
  let heardAt = 0;
  /** The connection looks open, but nothing comes through. Browsers can take minutes to notice. */
  let isQuiet = false;

  const send = (message: ClientMessage) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(message));
    sent += 1;
  };

  const open = () => {
    joinedAt = Infinity;
    socket = new WebSocket(`${server}/parties/farm/${code}`);
    socket.addEventListener("open", () => {
      send({ type: "join", ...identity, create, knows: KNOWS });
    }, { signal });
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as ServerMessage;
      heardAt = performance.now();
      if (isQuiet) {
        isQuiet = false;
        onStatus("connected");
      }
      if (message.type === "pong") ping = performance.now() - message.t;
      onMessage(message);
      if (message.type === "welcome") {
        joinedAt = performance.now();
        onStatus("connected");
      }
    }, { signal });
    socket.addEventListener("close", (event) => {
      ping = null;
      isQuiet = false;
      const final = FINAL[event.code];
      if (final) {
        onStatus(final);
        return;
      }
      if (event.code === CLOSE_IDLE) {
        onStatus("idle");
        window.addEventListener("keydown", start, { once: true, signal });
        return;
      }
      // Keep trying even when full: a seat may free up.
      onStatus(event.code === CLOSE_FARM_FULL ? "full" : "connecting");
      if (performance.now() - joinedAt > STABLE_CONNECTION_MS) failures = 0;
      retry = setTimeout(open, Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** failures));
      failures += 1;
    }, { signal });
  };
  const start = () => {
    onStatus("connecting");
    open();
  };

  start();
  const heartbeat = setInterval(() => {
    send({ type: "ping", t: performance.now() });
  }, HEARTBEAT_MS);
  const listening = setInterval(() => {
    const isJoined = socket.readyState === WebSocket.OPEN && joinedAt !== Infinity;
    if (!isJoined || isQuiet || performance.now() - heardAt < quietLimit()) return;
    isQuiet = true;
    onStatus("connecting");
  }, LISTEN_EVERY_MS);
  signal.addEventListener("abort", () => {
    clearInterval(heartbeat);
    clearInterval(listening);
    clearTimeout(retry);
    const last = socket;
    // Closing a socket that is still opening logs an error, so let it open first.
    const hangUp = () => {
      last.close(CLOSE_LEFT);
    };
    if (last.readyState === WebSocket.CONNECTING) last.addEventListener("open", hangUp);
    else hangUp();
  });
  return { send, sentCount: () => sent, ping: () => ping };
}
