import { cleanName } from "../../shared/protocol";
import type { Identity } from "./net/connection";

const TOKEN_KEY = "farm-token";
const NAME_KEY = "farm-name";

/** This browser's secret identity. It decides which seat is yours, so it is never shown. */
export function identityFor(name: string): Identity {
  const token = localStorage.getItem(TOKEN_KEY) ?? crypto.randomUUID();
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(NAME_KEY, name);
  return { token, name };
}

export function savedName(): string {
  return cleanName(localStorage.getItem(NAME_KEY)) ?? "";
}
