import { LESSONS } from "./lessons";

const KEY = "farm-lessons";
/** Everything worth remembering: lessons done, and enemies met. */
const KNOWN: readonly string[] = [...LESSONS, "met-slug", "met-crow"];

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

/** Remembers lessons in this browser, so nobody is taught the same thing on every farm. */
export function createMemory(storage: Storage = localStorage) {
  const saved = (storage.getItem(KEY) ?? "").split(",");
  let learned: ReadonlySet<string> = new Set(KNOWN.filter((each) => saved.includes(each)));
  const keep = (next: ReadonlySet<string>) => {
    learned = next;
    storage.setItem(KEY, [...next].join(","));
  };
  return {
    get: (): ReadonlySet<string> => learned,
    add(thing: string): void {
      if (!learned.has(thing) && KNOWN.includes(thing)) keep(new Set([...learned, thing]));
    },
    hasLearnedAll: (): boolean => KNOWN.every((each) => learned.has(each)),
    forget: () => { keep(new Set()); },
    learnAll: () => { keep(new Set(KNOWN)); },
  };
}

let shared: ReturnType<typeof createMemory> | undefined;

/** The one memory the lessons and the settings screen share. */
export function lessonMemory(): ReturnType<typeof createMemory> {
  shared ??= createMemory();
  return shared;
}
