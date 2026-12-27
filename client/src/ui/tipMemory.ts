// What this browser remembers of tips and advice. Each player's own: nothing here is saved on the server or sent.
const KEY = "farm-tips";

/** Advice the tile line gives while planting. Said in words the first few times, then only marked. */
export const ADVICE = ["wants", "likes", "richer", "tires"] as const;
export type Advice = (typeof ADVICE)[number];

interface Kept {
  /** Tips seen, oldest first. */
  readonly seen: readonly string[];
  /** The tip this morning showed, so it stays the same until the next day. */
  readonly today: { readonly day: number; readonly tip: string } | null;
  readonly met: Readonly<Partial<Record<Advice, number>>>;
  /** The switch "Tips in the morning". */
  readonly on: boolean;
}

const FRESH: Kept = { seen: [], today: null, met: {}, on: true };

/** Reads what was kept. Anything missing or damaged starts fresh, one part at a time. */
function parse(saved: string | null): Kept {
  let data: Partial<Record<keyof Kept, unknown>> = {};
  try {
    const parsed: unknown = JSON.parse(saved ?? "{}");
    if (typeof parsed === "object" && parsed !== null) data = parsed;
  } catch {
    return FRESH;
  }
  const { seen, today, met, on } = data;
  const todays = today as Partial<NonNullable<Kept["today"]>> | null | undefined;
  const counts: Readonly<Record<string, unknown>> = typeof met === "object" && met !== null ? { ...met } : {};
  return {
    seen: Array.isArray(seen) ? seen.filter((id): id is string => typeof id === "string") : [],
    today: typeof todays?.day === "number" && typeof todays.tip === "string" ? { day: todays.day, tip: todays.tip } : null,
    met: Object.fromEntries(ADVICE.flatMap((advice) => (typeof counts[advice] === "number" ? [[advice, counts[advice]]] : []))),
    on: typeof on === "boolean" ? on : true,
  };
}

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

export function createTipMemory(storage: Storage = localStorage) {
  let kept = parse(storage.getItem(KEY));
  const keep = (next: Kept): void => {
    kept = next;
    storage.setItem(KEY, JSON.stringify(next));
  };
  return {
    /** Newest first, as the board's page lists them. */
    seen: (): readonly string[] => kept.seen.toReversed(),
    /** The tip already shown on this day, or null. */
    // shortcut: another farm on the same day number gets the same tip again that day, save the farm code with it if that ever matters.
    today: (day: number): string | null => (kept.today?.day === day ? kept.today.tip : null),
    show(tip: string, day: number): void {
      keep({ ...kept, seen: [...kept.seen.filter((id) => id !== tip), tip], today: { day, tip } });
    },
    met: (advice: Advice): number => kept.met[advice] ?? 0,
    meet(advice: Advice): void {
      keep({ ...kept, met: { ...kept.met, [advice]: (kept.met[advice] ?? 0) + 1 } });
    },
    isOn: (): boolean => kept.on,
    setOn(on: boolean): void {
      keep({ ...kept, on });
    },
  };
}

export type TipMemory = ReturnType<typeof createTipMemory>;

let shared: TipMemory | undefined;

/** The one memory the morning, the tile line, the settings and the board's page share. */
export function tipMemory(): TipMemory {
  shared ??= createTipMemory();
  return shared;
}
