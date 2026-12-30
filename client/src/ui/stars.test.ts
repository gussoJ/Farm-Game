import { describe, expect, test } from "vitest";
import { NEW_NIGHT, type NightTally } from "../../../shared/book";
import { payLine, starLines } from "./stars";

const fine: NightTally = { crops: 24, lost: 0, downs: 0, beaten: { slug: 10, crow: 4 }, byPlayers: 14, skilled: 5 };
const why = (tally: NightTally) => starLines(tally).map((line) => line.why);

describe("each star's line", () => {
  test("names the three stars in the plan's order and says which were earned", () => {
    const lines = starLines({ ...fine, downs: 1 });

    expect(lines.map(({ title }) => title)).toEqual(["Field", "Standing", "Craft"]);
    expect(lines.map(({ earned }) => earned)).toEqual([true, false, true]);
  });

  test("says why each star was earned", () => {
    expect(why(fine)).toEqual(["No crop lost.", "Nobody went down.", "5 of 14 pests finished or hit on a weak point."]);
    expect(why({ ...fine, lost: 2 })[0]).toBe("Only 2 of 24 crops lost.");
  });

  test("says why each star was missed, with the number that would have earned it", () => {
    expect(why({ ...fine, lost: 5, downs: 1, skilled: 2 })).toEqual(["5 of 24 crops lost. 2 at most.", "One of you went down.", "2 of 14 pests finished or hit on a weak point. 5 needed."]);
    expect(why({ ...fine, downs: 3 })[1]).toBe("You went down 3 times.");
  });

  test("a night that ended because everyone was down says so, with the crops trampled for it", () => {
    const standing = (downs: number, trampled: number) => starLines({ ...fine, downs }, trampled)[1]?.why;

    expect(standing(3, 3)).toBe("You went down 3 times. With nobody up, the night ended and 3 crops were trampled.");
    expect(standing(2, 1)).toBe("You went down 2 times. With nobody up, the night ended and 1 crop was trampled.");
    expect(standing(2, 0)).toBe("You went down 2 times.");
  });

  test("a field under ten crops may lose none, and its line says so", () => {
    expect(why({ ...fine, crops: 6, lost: 1 })[0]).toBe("1 of 6 crops lost. None may be lost.");
    expect(why({ ...fine, crops: 1, lost: 1 })[0]).toBe("1 of 1 crop lost. None may be lost.");
    expect(why({ ...fine, crops: 8, lost: 2 })[0]).toBe("2 of 8 crops lost. None may be lost.");
  });

  test("one pest is a pest, not pests", () => {
    expect(why({ ...fine, byPlayers: 1, skilled: 1 })[2]).toBe("1 of 1 pest finished or hit on a weak point.");
    expect(why({ ...fine, byPlayers: 1, skilled: 0 })[2]).toBe("0 of 1 pest finished or hit on a weak point. 1 needed.");
  });

  test("an empty field and a night without a kill of the players' own each get plain words", () => {
    expect(why(NEW_NIGHT)).toEqual(["No crop stood at nightfall.", "Nobody went down.", "You beat no pest yourselves."]);
    expect(starLines(NEW_NIGHT).map(({ earned }) => earned)).toEqual([false, true, false]);
    expect(why({ ...NEW_NIGHT, lost: 1 })[0]).toBe("No crop stood at nightfall.");
  });
});

describe("a swarm night", () => {
  test("says its slugs do not count, so nobody reads that they beat no pest", () => {
    expect(why({ ...fine, swarm: true, byPlayers: 0, skilled: 0 })[2]).toBe("A swarm's slugs do not count.");
  });

  test("counts its other pests, and says the slugs are left out", () => {
    expect(why({ ...fine, swarm: true, byPlayers: 1, skilled: 0 })[2]).toBe("Slugs aside, 0 of 1 pest finished or hit on a weak point. 1 needed.");
  });
});

describe("what the stars paid", () => {
  test("three stars: the find and the material, with the material's picture", () => {
    expect(payLine(fine)).toEqual({ text: "Three stars: a find and 1 slime.", icon: "slime" });
    expect(payLine({ ...fine, beaten: { beetle: 3 } })).toEqual({ text: "Three stars: a find and 1 shell.", icon: "shell" });
  });

  test("two stars: the find", () => {
    expect(payLine({ ...fine, downs: 1 })).toEqual({ text: "Two stars: one more find today.", icon: "crate" });
  });

  test("fewer: no line, for nothing was paid", () => {
    expect(payLine({ ...fine, downs: 1, lost: 9 })).toBeNull();
  });
});
