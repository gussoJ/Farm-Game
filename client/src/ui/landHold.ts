import type { LandId } from "../../../shared/state";
import { isTyping } from "../input";
import type { Prompt } from "../prompts";

/** How long E is held at a land's sign before it is bought, so a passing tap never spends a fortune. */
const HOLD_SECONDS = 1;

/**
 * Counts a hold of E at a land's sign: the prompt's ring fills, and when it is full the land is bought, once per hold.
 * `seconds` is the time now; `isDown` whether E is held.
 */
export function createLandHold(onBuy: (land: LandId) => void) {
  let since: number | null = null;
  let bought = false;
  return (prompt: Prompt | null, isDown: boolean, seconds: number): Prompt | null => {
    const land = prompt?.land;
    if (!isDown || !land) [since, bought] = [null, isDown && bought];
    if (!prompt || !land || !isDown || bought) return prompt;
    since ??= seconds;
    const progress = (seconds - since) / HOLD_SECONDS;
    if (progress < 1) return { ...prompt, progress };
    bought = true;
    onBuy(land);
    return { ...prompt, progress: 1 };
  };
}

/** Whether E is held right now, as the land's sign needs to know. */
export function createEKey(signal: AbortSignal): () => boolean {
  let isDown = false;
  window.addEventListener("keydown", (event) => {
    if (event.code === "KeyE" && !isTyping(event) && !document.querySelector("dialog[open]")) isDown = true;
  }, { signal });
  window.addEventListener("keyup", (event) => {
    if (event.code === "KeyE") isDown = false;
  }, { signal });
  window.addEventListener("blur", () => (isDown = false), { signal });
  return () => isDown;
}
