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
