import { expect, test } from "vitest";
import { BLUEPRINTS } from "../../../shared/tuning";
import { BLUEPRINT_DOES } from "./does";
import { choiceSign } from "./specialChoice";

const crossbow = { weapon: "crossbow", options: ["twinBolts", "barbed"] } as const;

test("the sign names the weapon and shows its two specials, each with its picture, its name and one line of what it does", () => {
  const sign = choiceSign({ ...crossbow, picked: null });

  expect(sign.title).toBe("Pick a special for the Carrot Crossbow");
  expect(sign.picture).toBe("/assets/icons/crossbow.png");
  expect(sign.cards).toEqual([
    { id: "twinBolts", name: "Twin Bolts", does: "Two bolts in a narrow fan.", picture: "/assets/icons/blueprint-twinBolts.png", picked: false },
    { id: "barbed", name: "Barbed Bolts", does: BLUEPRINT_DOES.barbed, picture: "/assets/icons/blueprint-barbed.png", picked: false },
  ]);
});

test("with neither looked at there is nothing to take, and the sign says how to look", () => {
  expect(choiceSign({ ...crossbow, picked: null })).toMatchObject({ take: "Take one", canTake: false, hint: "Look at one" });
});

test("the button names the one it takes, so nobody takes the wrong one", () => {
  const sign = choiceSign({ ...crossbow, picked: "barbed" });

  expect(sign).toMatchObject({ take: "Take Barbed Bolts", canTake: true, hint: "Look at the other" });
  expect(sign.cards.map(({ picked }) => picked)).toEqual([false, true]);
});

test("every special has a line short enough for its card", () => {
  const specials = (Object.keys(BLUEPRINTS) as (keyof typeof BLUEPRINTS)[]).filter((id) => ["crossbow", "mortar", "blunderbuss"].includes(BLUEPRINTS[id].holder));

  expect(specials.filter((id) => BLUEPRINT_DOES[id].length > 40)).toEqual([]);
});
