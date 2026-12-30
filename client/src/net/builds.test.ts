// What a build does to a player's own movement, on the client and on the server: docs/SKILLS.md, sections 4 and 9.
import { describe, expect, test } from "vitest";
import { bodyOf, type Tree } from "../../../shared/skills";
import { type CraftedWeapon, type Farm, type GearId, NO_OUTFIT } from "../../../shared/state";
import { QUIET_NIGHT, treeIn, treeWith } from "../../../shared/testWorld";
import { BLUNDERBUSS, CROSSBOW, MORTAR, ROLL, STAMINA, TICK_HZ } from "../../../shared/tuning";
import { error, jittery, type Key, OPEN, play, RIGHT, STOP, TICK_MS } from "./testPlay";

const BUILDS: readonly (readonly [string, Tree])[] = [
  ["no build", treeWith({})],
  ["Light-footed", treeWith({ agility: 8 })],
  ["Dancer", treeWith({ agility: 14 })],
  ["Sturdy", treeWith({ strength: 8 })],
  ["Tank", treeWith({ strength: 14 })],
  ["Marksman", treeWith({ aim: 14 })],
  ["Homesteader", treeWith({ craft: 14 })],
  ["Light-footed and Sturdy", treeWith({ agility: 8, strength: 8 })],
  ["Dancer and Tank", treeWith({ agility: 14, strength: 14 })],
];
const KICKS: Readonly<Record<CraftedWeapon, number>> = { crossbow: CROSSBOW.kick, mortar: MORTAR.kick, blunderbuss: BLUNDERBUSS.kick };
const ARMED: Partial<Farm> = { ...QUIET_NIGHT, weapons: { crossbow: 1, mortar: 1, blunderbuss: 1 }, byproducts: { carrot: 9, tomato: 9, pumpkin: 9, mushroom: 0 } };
const OFFSETS = [13, 31, 47];
const LEFT = { x: -1, z: 0 } as const;

describe.each(BUILDS)("%s, at 80 ms ping with jitter", (_name, tree) => {
  const { thrown } = bodyOf(NO_OUTFIT, tree);

  test.each(["crossbow", "mortar", "blunderbuss"] as const)("the %s's recoil throws the shooter as far on the client as on the server, standing and walking", (tool) => {
    for (const offset of OFFSETS) {
      const shoot = (keys: readonly Key[], farm: Partial<Farm>) => play(keys, 1600, { delay: jittery, offset, start: { tool, angle: 0 }, farm: { ...ARMED, ...farm } });
      const standing = shoot([[100, "shot"]], treeIn(0, tree));
      const walking = shoot([[0, { x: 0, z: 1 }], [200, "shot"], [900, STOP]], treeIn(0, tree));

      expect(OPEN.x - standing.server.x).toBeCloseTo(KICKS[tool] * thrown, 6);
      for (const { path, server } of [standing, walking]) {
        const { drawn, alone } = path.at(-1) ?? { drawn: OPEN, alone: OPEN };
        expect(Math.hypot(drawn.x - server.x, drawn.z - server.z)).toBeLessThan(1e-4);
        // A client that never hears of the server's push has shown the very same one.
        expect(Math.hypot(alone.x - server.x, alone.z - server.z)).toBeLessThan(1e-4);
      }
      // The two begin the push some ticks apart, so the picture is off for a moment, by centimeters even when thrown farthest.
      expect(error(standing.path)).toBeLessThan(0.1);
    }
  });

  test.each<GearId | null>([null, "light", "grippy", "muddy"])("in %s boots both sides end every dodge on the same spot, with no correction", (boots) => {
    const keys: readonly Key[] = [[0, "shift"], [20, RIGHT], [500, "roll"], [1100, LEFT], [1150, "roll"], [1150 + ROLL.recovery * TICK_MS + 10, "roll"], [2300, STOP]];
    for (const offset of OFFSETS) {
      const farm = { ...ARMED, ...treeIn(0, tree), outfit: { ...NO_OUTFIT, worn: { boots, belt: null } } };
      const { path, server, rolled } = play(keys, 3400, { delay: jittery, offset, from: { x: -8, z: -5 }, start: { tool: "mortar" }, farm });

      expect(rolled).toBeGreaterThan(1);
      expect(error(path)).toBeLessThan(1e-5);
      expect(path.at(-1)?.drawn).toEqual({ x: server.x, z: server.z });
      // The client is up to two ticks further on, and the bar is filling.
      expect(Math.abs((path.at(-1)?.stamina ?? 0) - server.stamina)).toBeLessThan((2 * STAMINA.regain) / TICK_HZ + 1e-9);
    }
  });
});
