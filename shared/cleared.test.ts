import { describe, expect, test } from "vitest";
import { clearCovered } from "./cleared";
import { upgradeFarm } from "./migrate";
import { SAVED_IN_P4 } from "./savedInP4";
import { newFarm, type Structure } from "./state";
import { inStock } from "./structures";
import { NOTICE_BOARD } from "./tuning";
import { isBuildableGround, squareAt } from "./world";

const under = squareAt(NOTICE_BOARD) ?? -1;
/** The board is wider than a square, so it stands on two. */
const beside = squareAt({ x: NOTICE_BOARD.x - 1.2, z: NOTICE_BOARD.z }) ?? -1;
const built = (id: number, kind: Structure["kind"], square: number, more: Partial<Structure> = {}): Structure => ({ id, kind, square, hp: 70, cooldown: 0, ...more });

describe("what a farm built where the notice board now stands", () => {
  test("stood on squares where nothing can be built any more", () => {
    expect(under).not.toBe(beside);
    for (const square of [under, beside]) expect(isBuildableGround(square, false, 0)).toBe(false);
  });

  test("goes back into stock, a damaged wall as a whole one, and the rest of the farm stays", () => {
    const farm = {
      ...newFarm(1),
      walls: 2,
      tech: { ...newFarm(1).tech, turret: 1 },
      gadgets: { glueTrap: 0, shellWall: 1 },
      structures: [built(1, "wall", under, { hp: 20 }), built(2, "wall", beside, { shell: true }), built(3, "wall", 600), built(4, "turret", 640)],
    };

    const cleared = clearCovered(farm);

    expect(cleared.structures.map(({ id }) => id)).toEqual([3, 4]);
    expect(cleared.walls).toBe(3);
    expect(cleared.gadgets).toEqual({ glueTrap: 0, shellWall: 2 });
  });

  test("gives a glue trap back, and a turret or a sprinkler by no longer standing", () => {
    const farm = { ...newFarm(1), tech: { ...newFarm(1).tech, turret: 1 }, structures: [built(1, "glueTrap", under), built(2, "turret", beside)] };

    const cleared = clearCovered(farm);

    expect(cleared.structures).toEqual([]);
    expect(cleared.gadgets.glueTrap).toBe(1);
    expect(inStock(cleared, "turret")).toBe(1);
  });

  test("gives the seed of a thornbush back", () => {
    const farm = { ...newFarm(1), thorns: [{ id: 1, square: under, grown: 2, uses: 4 }, { id: 2, square: 900, grown: 1, uses: 5 }] };

    const cleared = clearCovered(farm);

    expect(cleared.thorns.map(({ id }) => id)).toEqual([2]);
    expect(cleared.seeds.thornbush).toBe(farm.seeds.thornbush + 1);
  });

  test("leaves a farm with nothing there exactly as it is", () => {
    const farm = newFarm(1);

    expect(clearCovered(farm)).toBe(farm);
  });

  test("is cleared whenever a saved farm is opened, whatever its version", () => {
    const wall = built(90, "wall", under);
    const old = upgradeFarm({ ...SAVED_IN_P4, structures: [...SAVED_IN_P4.structures, wall] });
    const current = upgradeFarm({ ...old, structures: [...old.structures, wall] });

    for (const farm of [old, current]) expect(farm.structures.map(({ id }) => id)).toEqual(SAVED_IN_P4.structures.map(({ id }) => id));
    expect(old.walls).toBe(SAVED_IN_P4.walls + 1);
    expect(current.walls).toBe(old.walls + 1);
  });
});
