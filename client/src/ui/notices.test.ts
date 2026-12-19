import { describe, expect, test } from "vitest";
import { addNotice, type Notice, NOTICES_KEPT, noticeWhen } from "./notices";

const notice = (title: string, day = 1): Notice => ({ title, detail: "", day, phase: "day" });

describe("the notices", () => {
  test("puts the newest first", () => {
    const list = addNotice(addNotice([], notice("first")), notice("second"));

    expect(list.map(({ title }) => title)).toEqual(["second", "first"]);
  });

  test("keeps only the last twelve", () => {
    const many = Array.from({ length: NOTICES_KEPT + 3 }, (_, index) => notice(`number ${index}`));

    const list = many.reduce(addNotice, [] as readonly Notice[]);

    expect(list).toHaveLength(12);
    expect(list[0]?.title).toBe("number 14");
    expect(list.at(-1)?.title).toBe("number 3");
  });

  test("does not change the list it was given", () => {
    const before: readonly Notice[] = [notice("old")];

    addNotice(before, notice("new"));

    expect(before).toHaveLength(1);
  });

  test("says the day and the time of day", () => {
    expect(noticeWhen({ day: 3, phase: "dusk" })).toBe("Day 3, dusk");
    expect(noticeWhen({ day: 1, phase: "day" })).toBe("Day 1, daytime");
  });
});
