import { MAX_MESSAGE_LENGTH, type PLAYER_SLOTS } from "./tuning";

export type Slot = (typeof PLAYER_SLOTS)[number];
export type Axis = -1 | 0 | 1;

/** Which way a player is trying to walk. +x is right, +z is toward the camera. */
export interface MoveInput {
  readonly x: Axis;
  readonly z: Axis;
}

export interface PlayerState {
  readonly slot: Slot;
  readonly x: number;
  readonly z: number;
}

export type ClientMessage =
  /** Sent only when the held keys change. */
  ({ readonly type: "move" } & MoveInput) | { readonly type: "ping"; readonly t: number };

export type ServerMessage =
  /** Full state, sent once on joining. */
  | { readonly type: "welcome"; readonly slot: Slot; readonly players: readonly PlayerState[] }
  /** Only the players that changed since the last snapshot. */
  | { readonly type: "snapshot"; readonly players: readonly PlayerState[] }
  | { readonly type: "left"; readonly slot: Slot }
  | { readonly type: "pong"; readonly t: number };

/** WebSocket close code for a farm that already has both players. */
export const CLOSE_FARM_FULL = 4001;
/** WebSocket close code for a player who went quiet or stopped moving for too long. */
export const CLOSE_IDLE = 4002;
/** Standard WebSocket close code for a message that breaks the rules. */
export const CLOSE_BAD_MESSAGE = 1008;

export function isFarmCode(value: string | null): value is string {
  return value !== null && /^[A-Z]{6}$/.test(value);
}

function isAxis(value: unknown): value is Axis {
  return value === -1 || value === 0 || value === 1;
}

/** Checks an untrusted message. Returns null if anything about it is wrong. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_LENGTH) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { type, x, z, t } = data as Record<string, unknown>;
  if (type === "move" && isAxis(x) && isAxis(z)) return { type, x, z };
  if (type === "ping" && typeof t === "number") return { type, t };
  return null;
}
