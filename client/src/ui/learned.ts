import type { GameEvent, Slot, Tool } from "../../../shared/state";
import { isWeapon } from "../../../shared/weapons";

const KEY = "farm-learned";
/** Everything a hint can teach. */
const SKILLS = ["walk", "fight", "craft", "switch", "wall", "turret", "sprinkler", "roll", "ping", "crow"] as const;
export type Skill = (typeof SKILLS)[number];
/** What a player has shown they can do. Hints about it are over for good. */
export type Learned = ReadonlySet<Skill>;

/** What an event shows this player has understood. Building and crafting count whoever does it, because the farm has it then. */
export function skillIn(event: GameEvent, self: Slot): Skill | null {
  switch (event.type) {
    case "killed":
      return event.enemy === "crow" ? "crow" : "fight";
    case "hit":
      return event.enemy === "crow" ? "crow" : null;
    case "crafted":
      return "craft";
    case "placed":
      return event.item;
    case "rolled":
      return event.slot === self ? "roll" : null;
    case "pinged":
      return event.slot === self ? "ping" : null;
    default:
      return null;
  }
}

/** Having any weapon but the first one in hand shows that switching is understood. */
export const hasSwitched = (tool: Tool): boolean => isWeapon(tool) && tool !== "shooter";

export function parseLearned(saved: string | null): Learned {
  return new Set(SKILLS.filter((skill) => (saved ?? "").split(",").includes(skill)));
}

/** Remembers skills in this browser, so nobody is taught the same thing on every farm. */
export function createMemory(storage: Pick<Storage, "getItem" | "setItem"> = localStorage) {
  let learned = parseLearned(storage.getItem(KEY));
  return {
    get: (): Learned => learned,
    add(skill: Skill): void {
      if (learned.has(skill)) return;
      learned = new Set([...learned, skill]);
      storage.setItem(KEY, [...learned].join(","));
    },
  };
}
