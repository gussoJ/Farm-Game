const KEY = "farm-settings";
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

export interface SettingsStore {
  readonly get: () => Settings;
  readonly change: (part: Partial<Settings>) => void;
  /** Calls `listener` now and after every change. */
  readonly watch: (listener: (settings: Settings) => void) => void;
}

export function createSettings(storage: Pick<Storage, "getItem" | "setItem"> = localStorage): SettingsStore {
  let current = parseSettings(storage.getItem(KEY));
  const listeners: ((settings: Settings) => void)[] = [];
  return {
    get: () => current,
    change: (part) => {
      current = { ...current, ...part };
      storage.setItem(KEY, JSON.stringify(current));
      for (const listener of listeners) listener(current);
    },
    watch: (listener) => {
      listeners.push(listener);
      listener(current);
    },
  };
}
