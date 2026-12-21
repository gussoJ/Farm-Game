import { expect, test, vi } from "vitest";
import { createSettings, parseSettings } from "./settings";

function fakeStorage(saved: Readonly<Record<string, string>> = {}) {
  const kept = new Map(Object.entries(saved));
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, next: string) => void kept.set(key, next) };
}

test("damaged or missing values fall back one at a time, and good ones are kept", () => {
  expect(parseSettings('{"music":7,"effects":0.2,"shake":"yes","quality":"ultra"}')).toEqual({
    music: 0.6,
    effects: 0.2,
    shake: true,
    quality: "high",
  });
  for (const bad of [null, "{", "null", "[]", "4"]) expect(parseSettings(bad)).toEqual(parseSettings("{}"));
});

test("changes are saved, announced, and still there next time", () => {
  const storage = fakeStorage();
  const settings = createSettings(storage);
  const heard = vi.fn();
  settings.watch(heard);

  settings.change({ shake: false });

  expect(heard).toHaveBeenCalledTimes(2);
  expect(heard).toHaveBeenLastCalledWith(expect.objectContaining({ shake: false, music: 0.6 }));
  expect(createSettings(storage).get().shake).toBe(false);
});

test("a suggested graphics setting is used until the player chooses one, and never saved", () => {
  const storage = fakeStorage();
  const settings = createSettings(storage);
  settings.change({ music: 0.3 });

  settings.suggest({ quality: "medium" });

  expect(settings.get().quality).toBe("medium");
  expect(createSettings(storage).get().quality).toBe("high");
});

test("a graphics setting the player chose is kept over a suggestion", () => {
  const storage = fakeStorage({ "farm-choices": '{"quality":"high"}' });
  const settings = createSettings(storage);

  settings.suggest({ quality: "low" });

  expect(settings.get().quality).toBe("high");
});

test("settings from the first version are kept, and its default graphics still take a suggestion", () => {
  const storage = fakeStorage({ "farm-settings": '{"music":0.3,"effects":0.8,"shake":false,"quality":"high"}' });
  const settings = createSettings(storage);

  settings.suggest({ quality: "low" });

  expect(settings.get()).toEqual({ music: 0.3, effects: 0.8, shake: false, quality: "low" });
});

test("graphics picked in the first version are kept over a suggestion, also after the next change", () => {
  const storage = fakeStorage({ "farm-settings": '{"music":0.3,"effects":0.8,"shake":true,"quality":"medium"}' });
  createSettings(storage).change({ shake: false });
  const settings = createSettings(storage);

  settings.suggest({ quality: "low" });

  expect(settings.get()).toEqual({ music: 0.3, effects: 0.8, shake: false, quality: "medium" });
});

test("a damaged graphics setting is not a choice", () => {
  const settings = createSettings(fakeStorage({ "farm-choices": '{"quality":"ultra"}' }));

  settings.suggest({ quality: "low" });

  expect(settings.get().quality).toBe("low");
});
