import type { View } from "../../shared/snapshot";
import type { Buildable, Tool, Weapon } from "../../shared/state";
import { inStock, itemOf } from "../../shared/structures";
import { gunOf, handOver, isWeapon } from "../../shared/weapons";

/** The keys 1 to 4, in order. Two of them hold several tools. */
export const TOOL_SLOTS = ["seeds", "can", "weapon", "build"] as const;
export type ToolSlot = (typeof TOOL_SLOTS)[number];

export const WEAPONS: readonly Weapon[] = ["shooter", "crossbow", "mortar", "blunderbuss", "wobbler"];
export const BUILDABLES: readonly Buildable[] = ["wall", "turret", "mortarTurret", "boltThrower", "crowRattle", "sprinkler", "glueTrap", "shellWall"];

export function isBuildable(tool: Tool): tool is Buildable {
  return (BUILDABLES as readonly Tool[]).includes(tool);
}

export function slotOf(tool: Tool): ToolSlot {
  if (isWeapon(tool)) return "weapon";
  return isBuildable(tool) ? "build" : tool;
}

/** Tools behind a key right now: no weapon that is empty, since it cannot be held. Things that are standing count, because holding one is how they are picked up. */
export function toolsIn(slot: ToolSlot, view: View): readonly Tool[] {
  switch (slot) {
    case "weapon":
      return WEAPONS.filter((weapon) => gunOf(weapon, view) !== null && handOver(weapon, view.byproducts) === weapon);
    case "build":
      return BUILDABLES.filter((item) => inStock(view, item) > 0 || view.structures.some((each) => itemOf(each) === item));
    default:
      return [slot];
  }
}

/** What pressing a key puts in hand: the tool held last from that key, or the next one if it is already in hand. Null for nothing. */
export function nextTool(slot: ToolSlot, held: Tool, last: Tool | null, view: View): Tool | null {
  const tools = toolsIn(slot, view);
  if (slotOf(held) === slot) return tools[(tools.indexOf(held) + 1) % tools.length] ?? null;
  return last && tools.includes(last) ? last : (tools[0] ?? null);
}
