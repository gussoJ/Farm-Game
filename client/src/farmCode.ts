import { isFarmCode } from "../../shared/protocol";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const CODE_LENGTH = 6;

function randomFarmCode(): string {
  const numbers = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
  return Array.from(numbers, (number) => LETTERS.charAt(number % LETTERS.length)).join("");
}

/** The farm in the address bar, or a new one. The address becomes the invite link. */
export function currentFarmCode(): string {
  const url = new URL(location.href);
  const asked = url.searchParams.get("farm")?.toUpperCase() ?? null;
  const code = isFarmCode(asked) ? asked : randomFarmCode();
  url.searchParams.set("farm", code);
  history.replaceState(null, "", url);
  return code;
}
