import type { Action } from "./actions";
import type { Snapshot, View } from "./snapshot";
import { type Axis, type CropId, type DishId, NO_CROPS, NO_DISHES, type Slot, type Tool } from "./state";
import { MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH } from "./tuning";

export type ClientMessage =
  /** Always first. The token is this browser's secret identity; `create` allows starting a new farm. */
  | { readonly type: "join"; readonly token: string; readonly name: string; readonly create: boolean }
  | { readonly type: "ping"; readonly t: number }
  | Action;

export type ServerMessage =
  /** Full state, sent once on joining. */
  | { readonly type: "welcome"; readonly slot: Slot; readonly view: View }
  /** Only what changed since the last one. */
  | ({ readonly type: "snapshot" } & Snapshot)
  | { readonly type: "pong"; readonly t: number };

/** WebSocket close codes. Codes from 4000 up are free for apps to define. */
export const CLOSE_FARM_FULL = 4001;
/** Went quiet, or did nothing for too long. */
export const CLOSE_IDLE = 4002;
/** The same player joined again somewhere else. */
export const CLOSE_REPLACED = 4003;
/** Joined a code that nobody has created. */
export const CLOSE_NO_FARM = 4004;
/** Standard code for a message that breaks the rules. */
export const CLOSE_BAD_MESSAGE = 1008;

export function isFarmCode(value: string | null): value is string {
  return value !== null && /^[A-Z]{6}$/.test(value);
}

/** Trims a typed name and drops control characters. Returns null if nothing usable is left. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\p{C}/gu, "").trim();
  return name.length > 0 && name.length <= MAX_NAME_LENGTH ? name : null;
}

/** Three decimals is under a millimeter, and keeps messages small. */
export function encode(message: ServerMessage): string {
  return JSON.stringify(message, (_key, value: unknown) =>
    typeof value === "number" ? Math.round(value * 1000) / 1000 : value,
  );
}

const isAxis = (value: unknown): value is Axis => value === -1 || value === 0 || value === 1;
const isTool = (value: unknown): value is Tool => value === "seeds" || value === "can" || value === "shooter";
const isWhole = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const isCrop = (value: unknown): value is CropId => typeof value === "string" && Object.hasOwn(NO_CROPS, value);
const isDish = (value: unknown): value is DishId => typeof value === "string" && Object.hasOwn(NO_DISHES, value);
const isFlag = (value: unknown): value is boolean => typeof value === "boolean";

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
  const { type, ...rest } = data as Record<string, unknown>;
  const { x, z, seq, t, angle, tool, tile, down, ready, token, create, crop, dish, count } = rest;
  switch (type) {
    case "join": {
      const name = cleanName(rest["name"]);
      const validToken = typeof token === "string" && /^[0-9a-f-]{36}$/.test(token);
      return validToken && name !== null && isFlag(create) ? { type, token, name, create } : null;
    }
    case "ping":
      return typeof t === "number" ? { type, t } : null;
    case "move":
      return isAxis(x) && isAxis(z) && isWhole(seq) ? { type, x, z, seq } : null;
    case "aim":
      return typeof angle === "number" && Math.abs(angle) <= Math.PI ? { type, angle } : null;
    case "tool":
      return isTool(tool) ? { type, tool } : null;
    case "use":
      if (!isWhole(tile)) return null;
      if (tool === "seeds") return isCrop(crop) ? { type, tool, tile, crop } : null;
      return tool === "can" ? { type, tool, tile } : null;
    case "shoot":
      return isFlag(down) ? { type, down } : null;
    case "interact":
      return isFlag(down) && (tile === null || isWhole(tile)) && (dish === null || isDish(dish))
        ? { type, down, tile, dish }
        : null;
    case "ready":
      return isFlag(ready) ? { type, ready } : null;
    case "buy":
      return isCrop(crop) && isWhole(count) ? { type, crop, count } : null;
    default:
      return null;
  }
}
