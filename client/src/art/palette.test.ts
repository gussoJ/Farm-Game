import { expect, test } from "vitest";
import { DEFAULT_LOOKS, type Look, LOOKS } from "../../../shared/looks";
import { farmerColor, PALETTE } from "./palette";

/** What today's two farmers were painted in before anybody could choose. */
const SKIN = 0xf0b78c;
const INK = 0x3a2b2b;

test("the carrot farmer and the blueberry farmer keep exactly their colors", () => {
  const read = (look: Look) => ["Hat", "Band", "Top", "Trousers", "Skin", "Hair", "Ink", "mud"].map((part) => farmerColor(part, look));

  expect(read(DEFAULT_LOOKS[0])).toEqual([PALETTE.gold, PALETTE.red, PALETTE.carrot, PALETTE.slate, SKIN, INK, INK, PALETTE.mud]);
  expect(read(DEFAULT_LOOKS[1])).toEqual([PALETTE.cream, PALETTE.blue, PALETTE.blue, PALETTE.wood, SKIN, INK, INK, PALETTE.mud]);
});

test("every color a player can choose paints its own part and no other", () => {
  const [plain] = [DEFAULT_LOOKS[0]];
  const lists = [["Skin", LOOKS.skins, 4], ["Hair", LOOKS.hairs, 5], ["Top", LOOKS.topColors, 6], ["Trousers", LOOKS.trousersColors, 7]] as const;
  for (const [part, rows, place] of lists) {
    const looks = rows.map((_, row) => plain.map((each, index) => (index === place ? row : each)) as unknown as Look);

    expect(new Set(looks.map((look) => farmerColor(part, look))).size).toBe(rows.length);
    for (const [other] of lists.filter(([each]) => each !== part)) expect(new Set(looks.map((look) => farmerColor(other, look))).size).toBe(1);
  }
});

test("a straw hat never has the color of its own band", () => {
  LOOKS.topColors.forEach((_, row) => {
    const look: Look = [0, 0, 0, 0, 1, 0, row, 6, 0];
    expect(farmerColor("Hat", look)).not.toBe(farmerColor("Band", look));
  });
});

test("a part painted in a color nobody chose is an error, not a black farmer", () => {
  expect(() => farmerColor("Chartreuse", DEFAULT_LOOKS[0])).toThrow("Chartreuse");
});
