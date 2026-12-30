import { type Look, type RareId, RARES } from "../../shared/looks";
import { cleanName } from "../../shared/protocol";
import type { Identity } from "./net/connection";

const TOKEN_KEY = "farm-token";
const NAME_KEY = "farm-name";
const LOOK_KEY = "farm-look";
const FOUND_KEY = "farm-found";

/** This browser's secret identity. It decides which seat is yours, so it is never shown. */
export function identityFor(name: string): Identity {
  const token = localStorage.getItem(TOKEN_KEY) ?? crypto.randomUUID();
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(NAME_KEY, name);
  return {
    token,
    name,
    // Read again at every join, so a new connection brings the look chosen at the mirror since the last.
    get look() {
      return savedLook();
    },
  };
}

export function savedName(): string {
  return cleanName(localStorage.getItem(NAME_KEY)) ?? "";
}

/** What stands under a key. Undefined for nothing, or for something no version of the game wrote: only a hand-edited browser store has that. */
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}

/** The look this browser keeps, as its player chose it. `cleanLook` says what a farm makes of it. Undefined: nobody chose yet. */
export const savedLook = (): unknown => read(LOOK_KEY);

export function saveLook(look: Look): void {
  localStorage.setItem(LOOK_KEY, JSON.stringify(look));
}

function allFound(): Readonly<Record<string, unknown>> {
  const kept = read(FOUND_KEY);
  return typeof kept === "object" && !Array.isArray(kept) ? { ...kept } : {};
}

/** The rare things this player's own seat had found on a farm when it was last there. */
export function foundAt(code: string | null): readonly RareId[] {
  const found = code === null ? undefined : allFound()[code];
  return Array.isArray(found) ? RARES.filter((id) => found.includes(id)).toSorted((a, b) => found.indexOf(a) - found.indexOf(b)) : [];
}

export function rememberFound(code: string, found: readonly RareId[]): void {
  localStorage.setItem(FOUND_KEY, JSON.stringify({ ...allFound(), [code]: found }));
}
