/** Holds only what the player chose. */
const KEY = "farm-choices";
/** The first version kept every setting here, chosen or not. */
const OLD_KEY = "farm-settings";
const QUALITIES = ["low", "medium", "high"] as const;

export type Quality = (typeof QUALITIES)[number];

export interface Settings {
  /** Volumes from 0 to 1. */
  readonly music: number;
  readonly effects: number;
  readonly shake: boolean;
  readonly quality: Quality;
}

const DEFAULTS: Settings = { music: 0.6, effects: 0.8, shake: true, quality: "high" };

const volume = (value: unknown, fallback: number): number =>
  typeof value === "number" && value >= 0 && value <= 1 ? value : fallback;

/** Reads saved settings. Anything missing or damaged falls back to its default. */
export function parseSettings(saved: string | null): Settings {
  let data: Partial<Record<keyof Settings, unknown>> = {};
  try {
    const parsed: unknown = JSON.parse(saved ?? "{}");
    if (typeof parsed === "object" && parsed !== null) data = parsed;
  } catch {
    return DEFAULTS;
  }
  return {
    music: volume(data.music, DEFAULTS.music),
    effects: volume(data.effects, DEFAULTS.effects),
    shake: typeof data.shake === "boolean" ? data.shake : DEFAULTS.shake,
    quality: QUALITIES.find((quality) => quality === data.quality) ?? DEFAULTS.quality,
  };
}

/** The settings a saved text names, with their checked values. */
function pickChosen(saved: string, settings: Settings): Partial<Settings> {
  try {
    const data: unknown = JSON.parse(saved);
    if (typeof data !== "object" || data === null) return {};
    const named: Partial<Record<string, unknown>> = { ...data };
    // A damaged value fell back to its default, which nobody chose.
    return Object.fromEntries(Object.entries(settings).filter(([key, value]) => named[key] === value));
  } catch {
    return {};
  }
}

/** The first version saved every setting, so there only what differs from the default was a choice. */
function chosenBefore(old: string | null): Partial<Settings> {
  return Object.fromEntries(Object.entries(parseSettings(old)).filter(([key, value]) => value !== DEFAULTS[key as keyof Settings]));
}

export interface SettingsStore {
  readonly get: () => Settings;
  readonly change: (part: Partial<Settings>) => void;
  /** Like change, but only for what the player has never chosen, and not saved, so it is a guess until they choose. */
  readonly suggest: (part: Partial<Settings>) => void;
  /** Calls `listener` now and after every change. */
  readonly watch: (listener: (settings: Settings) => void) => void;
}

export function createSettings(storage: Pick<Storage, "getItem" | "setItem"> = localStorage): SettingsStore {
  const saved = storage.getItem(KEY);
  // Only what the player chose is saved, so a guess is never mistaken for a choice.
  let chosen: Partial<Settings> = saved === null ? chosenBefore(storage.getItem(OLD_KEY)) : pickChosen(saved, parseSettings(saved));
  let current: Settings = { ...DEFAULTS, ...chosen };
  const listeners: ((settings: Settings) => void)[] = [];
  const tell = () => {
    for (const listener of listeners) listener(current);
  };
  return {
    get: () => current,
    change: (part) => {
      current = { ...current, ...part };
      chosen = { ...chosen, ...part };
      storage.setItem(KEY, JSON.stringify(chosen));
      tell();
    },
    suggest: (part) => {
      const open = Object.fromEntries(Object.entries(part).filter(([key]) => !(key in chosen)));
      if (Object.keys(open).length === 0) return;
      current = { ...current, ...open };
      tell();
    },
    watch: (listener) => {
      listeners.push(listener);
      listener(current);
    },
  };
}
