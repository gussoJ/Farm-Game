import { describe, expect, test } from "vitest";
import { createMemory } from "./learned";

function fakeStorage() {
  const saved = new Map<string, string>();
  return { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) };
}

describe("what this browser has learned", () => {
  test("is kept across farms", () => {
    const storage = fakeStorage();
    createMemory(storage).add("plant");
    createMemory(storage).add("met-slug");
    expect([...createMemory(storage).get()].sort()).toEqual(["met-slug", "plant"]);
  });

  test("can be forgotten, so every lesson shows again", () => {
    const memory = createMemory(fakeStorage());
    memory.add("plant");
    memory.forget();
    expect(memory.get().size).toBe(0);
  });

  test("can be skipped, so no lesson shows", () => {
    const memory = createMemory(fakeStorage());
    memory.learnAll();
    expect(memory.hasLearnedAll()).toBe(true);
    expect(memory.get().has("revive")).toBe(true);
    expect(memory.get().has("met-crow")).toBe(true);
  });

  test("ignores words it does not know", () => {
    const storage = fakeStorage();
    storage.setItem("farm-lessons", "fly,,plant");
    expect([...createMemory(storage).get()]).toEqual(["plant"]);
  });
});

describe("a lesson that was not done", () => {
  test("rests for the rest of the day, comes back once on a later day, then never", () => {
    const storage = fakeStorage();
    const memory = createMemory(storage);
    memory.skip("ping", 2);
    expect(memory.resting(2).has("ping")).toBe(true);
    expect(createMemory(storage).resting(3).has("ping")).toBe(false);
    memory.skip("ping", 3);
    expect(memory.resting(9).has("ping")).toBe(true);
  });

  test("skipped late on one farm, shows again from the first day of a new farm", () => {
    const memory = createMemory(fakeStorage());

    memory.skip("craft", 12);

    expect(memory.resting(1).has("craft")).toBe(false);
    expect(memory.resting(11).has("craft")).toBe(false);
  });

  test("starts over when lessons are shown again", () => {
    const memory = createMemory(fakeStorage());
    memory.skip("walk", 1);
    memory.forget();
    expect(memory.resting(1).size).toBe(0);
  });
});
