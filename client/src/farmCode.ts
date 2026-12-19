import { isFarmCode } from "../../shared/protocol";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const CODE_LENGTH = 6;

export function randomFarmCode(): string {
  const numbers = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
  return Array.from(numbers, (number) => LETTERS.charAt(number % LETTERS.length)).join("");
}

export function readFarmCode(typed: string | null): string | null {
  const code = typed?.trim().toUpperCase() ?? null;
  return isFarmCode(code) ? code : null;
}

const LAST_KEY = "farm-last";

/** The farm played last in this browser, so a closed tab does not lose it. */
export function lastFarm(): string | null {
  return readFarmCode(localStorage.getItem(LAST_KEY));
}

/** Null forgets it, for a farm that does not exist. */
export function rememberFarm(code: string | null): void {
  if (code === null) localStorage.removeItem(LAST_KEY);
  else localStorage.setItem(LAST_KEY, code);
}

/** Only the tab that was playing goes straight back in. The same link in another tab would take that tab's seat, so it waits for Continue. */
export function isReload(inAddress: string, playingInThisTab: string | null): boolean {
  return inAddress === playingInThisTab;
}

export function codeInAddress(): string | null {
  return readFarmCode(new URL(location.href).searchParams.get("farm"));
}

/** Puts the farm in the address bar, which makes the address the invite link. */
export function showCodeInAddress(code: string): void {
  const url = new URL(location.href);
  url.searchParams.set("farm", code);
  history.replaceState(null, "", url);
}
