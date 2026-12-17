import { expect, test, vi } from "vitest";
import { createSettings, parseSettings } from "./settings";

function fakeStorage(saved: string | null) {
  let value = saved;
  return { getItem: () => value, setItem: (_key: string, next: string) => (value = next) };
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
  const storage = fakeStorage(null);
  const settings = createSettings(storage);
  const heard = vi.fn();
  settings.watch(heard);

  settings.change({ shake: false });

  expect(heard).toHaveBeenCalledTimes(2);
  expect(heard).toHaveBeenLastCalledWith(expect.objectContaining({ shake: false, music: 0.6 }));
  expect(createSettings(storage).get().shake).toBe(false);
});

test("a suggested graphics setting is used until the player chooses one, and never saved", () => {
  const storage = fakeStorage(null);
  const settings = createSettings(storage);
  settings.change({ music: 0.3 });

  settings.suggest({ quality: "medium" });

  expect(settings.get().quality).toBe("medium");
  expect(createSettings(storage).get().quality).toBe("high");
});

test("a graphics setting the player chose is kept over a suggestion", () => {
  const storage = fakeStorage('{"quality":"high"}');
  const settings = createSettings(storage);

  settings.suggest({ quality: "low" });

  expect(settings.get().quality).toBe("high");
});
