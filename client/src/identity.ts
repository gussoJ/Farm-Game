import type { Look } from "../../shared/looks";
import { cleanName } from "../../shared/protocol";
import type { Identity } from "./net/connection";

const TOKEN_KEY = "farm-token";
const NAME_KEY = "farm-name";
const LOOK_KEY = "farm-look";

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

/** The look this browser keeps, as its player chose it. `cleanLook` says what a farm makes of it. Undefined: nobody chose yet. */
export function savedLook(): unknown {
  try {
    return JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null") ?? undefined;
  } catch {
    // Only a hand-edited browser store gets here, and then the seat's own look is right.
    return undefined;
  }
}

export function saveLook(look: Look): void {
  localStorage.setItem(LOOK_KEY, JSON.stringify(look));
}
