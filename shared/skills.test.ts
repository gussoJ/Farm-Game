// The skill tree: docs/SKILLS.md, and docs/PHASE16.md section 1.
import { describe, expect, test } from "vitest";
import { EMPTY_TREE, KNACKS, type RankId, RANKS, type Tree } from "./skills";
import { asSeat, newFarm, seatFarm } from "./state";
import { testWorld } from "./testWorld";

const tree = (ranks: Partial<Record<RankId, number>> = {}, knacks: Tree["knacks"] = []): Tree => ({ ranks: { ...EMPTY_TREE.ranks, ...ranks }, knacks });

test("the names stand in the order the saves and the skills message count on", () => {
  expect(RANKS).toEqual(["wind", "spring", "stride", "grit", "heavyHand", "secondWind", "quickHands", "steady", "keenEye", "sharpKnife", "longArm", "mender"]);
  expect(KNACKS).toEqual([
    ...["runAndGun", "vault", "flow", "sweep", "lendAHand", "strongBack", "lastStand", "shoulder"],
    ...["tumbleLoad", "spotter", "sharpShot", "followThrough", "shortRows", "longPour", "trapper", "greenThumb"],
  ]);
});

describe("each seat's own tree", () => {
  const [ann, bob] = [tree({ wind: 1 }), tree({ grit: 2 }, ["lendAHand"])];
  const farm = { ...newFarm(1), skills: [ann, bob] } as const;

  test("comes first on the farm as that seat has it, and turning the farm back puts both where they were", () => {
    const turned = seatFarm(farm, 1);

    expect(seatFarm(farm, 0).skills).toEqual([ann, bob]);
    expect(turned.skills[0]).toBe(bob);
    expect(turned.skills[1]).toBe(ann);
    expect(seatFarm(turned, 1)).toEqual(farm);
  });

  test("is what a rule run as that seat changes, and the partner's stays the very same", () => {
    const world = testWorld({ farm });
    const more = tree({ grit: 3 });

    const after = asSeat(world, 1, (seated) => ({ ...seated, farm: { ...seated.farm, skills: [more, seated.farm.skills[1]] } }));

    expect(after.farm.skills[0]).toBe(ann);
    expect(after.farm.skills[1]).toBe(more);
  });
});
