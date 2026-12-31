import type { Action } from "./actions";
import { KNACKS, RANKS } from "./skills";
import type { Snapshot, View } from "./snapshot";
import {
  type Axis,
  type Buildable,
  type BlueprintId,
  type DishId,
  type GearId,
  type GearSlot,
  type Holder,
  type Gadget,
  type LandId,
  NO_GADGETS,
  NOTHING_FITTED,
  NO_OUTFIT,
  NO_DISHES,
  NO_SEEDS,
  type Recipe,
  type SeedId,
  type Slot,
  type Sowable,
  type TechId,
  type Tool,
} from "./state";
import { BLUEPRINTS, GEAR, LAND, MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, SKILLS, TECH } from "./tuning";

export type ClientMessage =
  /**
   * Always first. The token is this browser's secret identity; `create` allows starting a new farm. The look is taken as it
   * comes, because only the farm knows what is open on it (`cleanLook`), and a client from before looks sends none. `knows` is the
   * newest phase whose events and drops this client can take (`KNOWS`); one from before phase 16 sends none and is sent none of them.
   */
  | { readonly type: "join"; readonly token: string; readonly name: string; readonly create: boolean; readonly look?: unknown; readonly knows?: number }
  /** The heartbeat, answered with a pong. A player's ping has the same type but carries a spot instead of a time. */
  | { readonly type: "ping"; readonly t: number }
  | Action;

export type ServerMessage =
  /** Full state, sent once on joining. */
  | { readonly type: "welcome"; readonly slot: Slot; readonly view: View }
  /** Only what changed since the last one. */
  | ({ readonly type: "snapshot" } & Snapshot)
  | { readonly type: "pong"; readonly t: number };

/**
 * What this build's client says it knows when it joins (older.ts). It counts releases, not phases: 16 and 17 are the phases of that
 * number, and 18 is phase 8, which was built after them. The next release with something new takes 19.
 */
export const KNOWS = 18;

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
/** True for the names listed, and nothing else. A record, so the compiler notices when one is missing. */
const isOneOf =
  <T extends string>(names: Readonly<Record<T, unknown>>) =>
  (value: unknown): value is T =>
    typeof value === "string" && Object.hasOwn(names, value);
const BUILDABLES: Readonly<Record<Buildable, true>> = { wall: true, turret: true, sprinkler: true, glueTrap: true, shellWall: true, mortarTurret: true, boltThrower: true, crowRattle: true };
const RECIPES: Readonly<Record<Recipe, true>> = { crossbow: true, mortar: true, blunderbuss: true, wall: true };
const isTool = isOneOf<Tool>({ seeds: true, can: true, shooter: true, crossbow: true, mortar: true, blunderbuss: true, wobbler: true, ...BUILDABLES });
const isBuildable = isOneOf(BUILDABLES);
const isRecipe = isOneOf(RECIPES);
const isTech = isOneOf<TechId>(TECH);
const isLand = isOneOf<LandId>(LAND);
const isBlueprint = isOneOf<BlueprintId>(BLUEPRINTS);
const isHolder = isOneOf<Holder>({ ...NOTHING_FITTED, ...NO_OUTFIT.fitted });
const isGear = isOneOf<GearId>(GEAR);
const isGearSlot = isOneOf<GearSlot>({ boots: true, belt: true });
const isGadget = isOneOf<Gadget>(NO_GADGETS);
const isSeed = isOneOf<SeedId>(NO_SEEDS);
const isSowable = (value: unknown): value is Sowable => value === "compost" || isSeed(value);
const isDish = isOneOf<DishId>(NO_DISHES);
/** A number like 1e999 arrives as Infinity, which would poison every sum it touches. */
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isWhole = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const isFlag = (value: unknown): value is boolean => typeof value === "boolean";
/** The steps of every rank, and places in the list of knacks, each at most once. Whether the seat may have them is the rules' to say. */
const isSteps = (value: unknown): value is readonly number[] => Array.isArray(value) && value.length === RANKS.length && value.every((steps) => isWhole(steps) && steps <= SKILLS.steps);
const isPlaces = (value: unknown): value is readonly number[] => Array.isArray(value) && value.every((place) => isWhole(place) && place < KNACKS.length) && new Set(value).size === value.length;

/** More ticks than any move lasts in a day, so `after` cannot be absurd. */
const MOST_AFTER = 1e7;

/** `seen`, `sprint` and `after` may be left out. If they are there, they must make sense. */
function optional(fields: Record<string, unknown>): { readonly seen?: number; readonly sprint?: boolean; readonly after?: number } | null {
  const { seen, sprint, after } = fields;
  const isAfter = typeof after === "number" && Number.isFinite(after) && after >= 0 && after <= MOST_AFTER;
  if ((seen !== undefined && !isWhole(seen)) || (sprint !== undefined && !isFlag(sprint)) || (after !== undefined && !isAfter)) return null;
  return { ...(seen !== undefined && { seen }), ...(sprint !== undefined && { sprint }), ...(after !== undefined && isAfter && { after }) };
}

function parseMove(type: "move" | "roll", fields: Record<string, unknown>): Action | null {
  const { x, z, seq } = fields;
  const extra = optional(fields);
  if (!extra || !isAxis(x) || !isAxis(z) || !isWhole(seq)) return null;
  // A roll always goes somewhere.
  if (type === "roll" && x === 0 && z === 0) return null;
  return { type, x, z, seq, ...extra };
}

/** A spring stock's shot: an aim, and a number and timing like any move. */
function parseSpring(fields: Record<string, unknown>): Action | null {
  const { angle, seq } = fields;
  const extra = optional(fields);
  if (!extra || !isNumber(angle) || Math.abs(angle) > Math.PI || !isWhole(seq)) return null;
  const { sprint, after } = extra;
  return { type: "spring", angle, seq, ...(sprint !== undefined && { sprint }), ...(after !== undefined && { after }) };
}

/** Checks everything a player can do. Returns only the fields that belong to the action. */
function parseAction(type: unknown, fields: Record<string, unknown>): Action | null {
  const { x, z, angle, distance, tool, tile, down, ready, crop, dish, count } = fields;
  const { recipe, item, square, tech, land, special, blueprint, holder, gear, gearSlot, gadget, r, k } = fields;
  const seen = optional(fields)?.seen;
  if (fields["seen"] !== undefined && seen === undefined) return null;
  const extra = seen === undefined ? {} : { seen };
  switch (type) {
    case "move":
    case "roll":
      return parseMove(type, fields);
    case "spring":
      return parseSpring(fields);
    case "aim":
      if (!isNumber(angle) || Math.abs(angle) > Math.PI) return null;
      return isNumber(distance) && distance >= 0 ? { type, angle, distance, ...extra } : null;
    case "tool":
      return isTool(tool) ? { type, tool } : null;
    case "use":
      if (!isWhole(tile)) return null;
      if (tool === "seeds") return isSowable(crop) ? { type, tool, tile, crop } : null;
      return tool === "can" ? { type, tool, tile } : null;
    case "shoot":
      return isFlag(down) ? { type, down, ...extra } : null;
    case "interact":
      return isFlag(down) && (tile === null || isWhole(tile)) && (dish === null || isDish(dish))
        ? { type, down, tile, dish }
        : null;
    case "craft":
      return isRecipe(recipe) ? { type, recipe } : null;
    case "place":
      return isBuildable(item) && isWhole(square) ? { type, item, square } : null;
    case "sowThorn":
    case "pickUp":
      return isWhole(square) ? { type, square } : null;
    case "toss":
      return isNumber(angle) && Math.abs(angle) <= Math.PI && isNumber(distance) && distance >= 0 ? { type, angle, distance } : null;
    case "ping":
      return isNumber(x) && isNumber(z) ? { type, x, z } : null;
    case "ready":
      return isFlag(ready) ? { type, ready } : null;
    case "buy":
      return isSeed(crop) && isWhole(count) ? { type, crop, count } : null;
    case "buyTech":
      return isTech(tech) ? { type, tech } : null;
    case "buyLand":
      return isLand(land) ? { type, land } : null;
    case "chooseOrder":
      return isFlag(special) ? { type, special } : null;
    case "buyBlueprint":
      return isBlueprint(blueprint) ? { type, blueprint } : null;
    case "choose":
      return isBlueprint(blueprint) ? { type, blueprint } : null;
    case "fit":
      return isHolder(holder) && (blueprint === null || isBlueprint(blueprint)) ? { type, holder, blueprint } : null;
    case "buyGear":
      return isGear(gear) ? { type, gear } : null;
    case "wear":
      return isGearSlot(gearSlot) && (gear === null || isGear(gear)) ? { type, gearSlot, gear } : null;
    case "makeGadget":
      return isGadget(gadget) ? { type, gadget } : null;
    case "skills":
      return isSteps(r) && isPlaces(k) ? { type, r, k } : null;
    default:
      return null;
  }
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
  const { type, ...rest } = data as Record<string, unknown>;
  const { token, create, t, look, knows } = rest;
  if (type === "join") {
    const name = cleanName(rest["name"]);
    const validToken = typeof token === "string" && /^[0-9a-f-]{36}$/.test(token);
    return validToken && name !== null && isFlag(create) ? { type, token, name, create, ...(look !== undefined && { look }), ...(isWhole(knows) && { knows }) } : null;
  }
  if (type === "look") return { type, look };
  if (type === "ping" && t !== undefined) return isNumber(t) ? { type, t } : null;
  return parseAction(type, rest);
}
