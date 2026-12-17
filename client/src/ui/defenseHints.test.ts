import { describe, expect, test } from "vitest";
import { viewOf } from "../../../shared/snapshot";
import { type Farm, NO_CROPS, type Player, type Tool } from "../../../shared/state";
import { aCrow, aSlug, aStructure, playerIn, testWorld } from "../../../shared/testWorld";
import { CROWS_FROM_DAY, WORKBENCH } from "../../../shared/tuning";
import { defenseHint } from "./defenseHints";
import { createMemory, hasSwitched, parseLearned, type Skill, skillIn } from "./learned";

interface Case {
  farm?: Partial<Farm>;
  self?: Partial<Player>;
  partner?: Partial<Player>;
  tool?: Tool;
  knows?: readonly Skill[];
}
function hint({ farm = {}, self = {}, partner = {}, tool = "shooter", knows = [] }: Case) {
  const world = testWorld({ farm: { day: 2, phase: "dusk", crops: NO_CROPS, ...farm }, one: self, two: partner });
  return defenseHint(viewOf(world, 0), playerIn(world, 0), tool, new Set(knows));
}
const noTech = { bigCan: 0, quickStove: 0, sprinkler: 0, turret: 0 };

describe("crafting", () => {
  const crops = { ...NO_CROPS, carrot: 4 };

  test("is explained at the first dusk that the farm can pay for something", () => {
    expect(hint({ farm: { crops } })).toEqual({ title: "Make a Carrot Crossbow", detail: "Press [E] at the workbench. It takes 4 carrots.", goal: { ...WORKBENCH } });
    expect(hint({ farm: { crops: { ...NO_CROPS, pumpkin: 1 } } })?.title).toBe("Make a Pumpkin Wall");
    expect(hint({})).toBeNull();
  });

  test("is not suggested while cooking still needs the crops, or once it has been done", () => {
    expect(hint({ farm: { crops, phase: "day" } })).toBeNull();
    expect(hint({ farm: { crops }, knows: ["craft"] })).toBeNull();
  });

  test("is followed by how to hold the new weapon", () => {
    const farm = { weapons: { crossbow: 1, mortar: 0 } };
    expect(hint({ farm, knows: ["craft"] })).toMatchObject({ title: "Try the Carrot Crossbow", detail: "Press [3] until you hold it. It shoots carrot tops." });
    expect(hint({ farm, knows: ["craft", "switch"] })).toBeNull();
  });
});

describe("building", () => {
  test("is explained step by step for the first of each thing", () => {
    expect(hint({ farm: { walls: 1 } })).toMatchObject({ title: "Place the Pumpkin Wall", detail: "Press [4] until you hold it." });
    expect(hint({ farm: { walls: 1 }, tool: "wall" })?.detail).toContain("Click free ground");
    expect(hint({ farm: { phase: "day", tech: { ...noTech, turret: 1 } } })?.title).toBe("Place the Scarecrow Turret");
  });

  test("is about the thing in hand when the farm owns several", () => {
    const farm = { walls: 1, tech: { ...noTech, turret: 1, sprinkler: 1 } };

    expect(hint({ farm, tool: "sprinkler" })).toMatchObject({ title: "Place the Sprinkler" });
    expect(hint({ farm, tool: "turret" })).toMatchObject({ title: "Place the Scarecrow Turret", detail: "Click free ground next to the field." });
    expect(hint({ farm, tool: "seeds" })?.title).toBe("Place the Pumpkin Wall");
  });

  test("does not talk about something else while a thing the player knows is in hand", () => {
    const farm = { walls: 1, tech: { ...noTech, turret: 1 } };

    expect(hint({ farm, tool: "wall", knows: ["wall"] })).toBeNull();
    expect(hint({ farm: { ...farm, walls: 0 }, tool: "wall", knows: ["wall"] })?.title).toBe("Place the Scarecrow Turret");
  });

  test("says that a sprinkler starts tomorrow, so nobody puts the can away today", () => {
    const detail = hint({ farm: { tech: { ...noTech, sprinkler: 1 } }, tool: "sprinkler" })?.detail;

    expect(detail).toContain("tomorrow morning");
    expect(detail).toContain("today still needs the can");
  });

  test("is over once one stands, and waits for daylight when the night allows only walls", () => {
    const tech = { ...noTech, turret: 1 };
    expect(hint({ farm: { tech, structures: [aStructure({ kind: "turret" })] } })).toBeNull();
    expect(hint({ farm: { tech }, knows: ["turret"] })).toBeNull();
    expect(hint({ farm: { tech, phase: "night" }, knows: ["ping"] })).toBeNull();
    expect(hint({ farm: { walls: 1, phase: "night" } })?.title).toBe("Place the Pumpkin Wall");
  });
});

describe("at night", () => {
  const night = { phase: "night", day: CROWS_FROM_DAY } as const;

  const bitten = { x: 0, z: 0, hp: 90 };
  const close = { ...night, walls: 1, slugs: [aSlug({ x: 1.5 })] };

  test("a first bite comes before everything else", () => {
    expect(hint({ farm: close, self: bitten })?.detail).toContain("[Space]");
    expect(hint({ farm: close, self: bitten, knows: ["roll"] })?.title).toBe("Place the Pumpkin Wall");
  });

  test("rolling is explained only while a hungry slug is close", () => {
    expect(hint({ farm: { ...close, slugs: [aSlug({ x: 6 })] }, self: bitten })?.title).toBe("Place the Pumpkin Wall");
    expect(hint({ farm: { ...close, slugs: [aSlug({ x: 1.5, full: true })] }, self: bitten })?.title).toBe("Place the Pumpkin Wall");
    expect(hint({ farm: { ...close, slugs: [] }, self: bitten })?.title).toBe("Place the Pumpkin Wall");
  });

  test("nothing competes with a partner who needs help", () => {
    expect(hint({ farm: close, self: bitten, partner: { hp: 0 } })).toBeNull();
  });

  test("a downed player learns to call for help", () => {
    expect(hint({ farm: night, self: { hp: 0 } })?.detail).toContain("[F]");
    expect(hint({ farm: night, self: { hp: 0 }, knows: ["ping"] })).toBeNull();
  });

  test("crows are announced from their first day on, until one has been hit", () => {
    expect(hint({ farm: { ...night, phase: "dusk" } })?.title).toBe("Crows come tonight");
    expect(hint({ farm: { ...night, crows: [aCrow()] } })?.title).toBe("Shoot the crow");
    expect(hint({ farm: { ...night, crows: [aCrow()] }, knows: ["crow", "ping"] })).toBeNull();
  });

  test("pinging comes last, from the second night on", () => {
    expect(hint({ farm: { phase: "night", day: 1 } })).toBeNull();
    expect(hint({ farm: { phase: "night", day: 2 } })?.title).toBe("Point things out");
  });
});

describe("what a player has learned", () => {
  test("comes from their own rolls and pings, and from whatever the farm makes or places", () => {
    expect(skillIn({ type: "rolled", slot: 0 }, 0)).toBe("roll");
    expect(skillIn({ type: "rolled", slot: 1 }, 0)).toBeNull();
    expect(skillIn({ type: "placed", slot: 1, item: "turret", square: 3 }, 0)).toBe("turret");
    expect(skillIn({ type: "crafted", slot: 1, recipe: "wall", level: 1 }, 0)).toBe("craft");
    expect([hasSwitched("shooter"), hasSwitched("mortar"), hasSwitched("can")]).toEqual([false, true, false]);
  });

  test("is still known on the next visit, and damaged notes are ignored", () => {
    let saved: string | null = null;
    const storage = { getItem: () => saved, setItem: (_: string, next: string) => (saved = next) };
    createMemory(storage).add("roll");
    createMemory(storage).add("ping");

    expect([...createMemory(storage).get()].sort()).toEqual(["ping", "roll"]);
    expect(parseLearned("fly,,roll").size).toBe(1);
    expect(parseLearned(null).size).toBe(0);
  });
});
