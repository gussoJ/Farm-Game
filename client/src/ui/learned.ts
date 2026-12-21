import { LESSONS } from "./lessons";

const KEY = "farm-lessons";
const SKIPPED_KEY = "farm-lessons-skipped";
/** A lesson left undone this often is not shown again. */
const MOST_SKIPS = 2;

interface Skip {
  readonly count: number;
  readonly day: number;
}

function readSkips(text: string | null): ReadonlyMap<string, Skip> {
  const entries = (text ?? "").split(",").flatMap((entry): [string, Skip][] => {
    const [lesson = "", count, day] = entry.split(":");
    return KNOWN.includes(lesson) ? [[lesson, { count: Number(count) || 0, day: Number(day) || 0 }]] : [];
  });
  return new Map(entries);
}
/** Everything worth remembering: lessons done, and enemies met. */
const KNOWN: readonly string[] = [...LESSONS, ...["slug", "crow", "beetle", "spitter", "ironback", "queen"].map((enemy) => `met-${enemy}`)];

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

/** Remembers lessons in this browser, so nobody is taught the same thing on every farm. */
export function createMemory(storage: Storage = localStorage) {
  const saved = (storage.getItem(KEY) ?? "").split(",");
  let learned: ReadonlySet<string> = new Set(KNOWN.filter((each) => saved.includes(each)));
  let skips = readSkips(storage.getItem(SKIPPED_KEY));
  const keep = (next: ReadonlySet<string>) => {
    learned = next;
    storage.setItem(KEY, [...next].join(","));
  };
  const keepSkips = (next: ReadonlyMap<string, Skip>) => {
    skips = next;
    storage.setItem(SKIPPED_KEY, [...next].map(([lesson, { count, day }]) => `${lesson}:${count}:${day}`).join(","));
  };
  return {
    get: (): ReadonlySet<string> => learned,
    add(thing: string): void {
      if (!learned.has(thing) && KNOWN.includes(thing)) keep(new Set([...learned, thing]));
    },
    hasLearnedAll: (): boolean => KNOWN.every((each) => learned.has(each)),
    /** A lesson went away undone on `day`: it rests for that day, and after MOST_SKIPS for good. */
    skip(lesson: string, day: number): void {
      keepSkips(new Map([...skips, [lesson, { count: (skips.get(lesson)?.count ?? 0) + 1, day }]]));
    },
    /** Lessons not to show on `day`. */
    resting: (day: number): ReadonlySet<string> =>
      // shortcut: another farm on the same day number rests it for that day too, save the farm code with a skip if that ever matters.
      new Set([...skips].filter(([, skip]) => skip.count >= MOST_SKIPS || day === skip.day).map(([lesson]) => lesson)),
    forget: () => {
      keep(new Set());
      keepSkips(new Map());
    },
    learnAll: () => { keep(new Set(KNOWN)); },
  };
}

let shared: ReturnType<typeof createMemory> | undefined;

/** The one memory the lessons and the settings screen share. */
export function lessonMemory(): ReturnType<typeof createMemory> {
  shared ??= createMemory();
  return shared;
}
