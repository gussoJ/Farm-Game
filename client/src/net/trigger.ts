import { SHOT_BUFFER } from "../../../shared/tuning";

/** Later than this after the weapon was ready, a held trigger starts a new rhythm instead of keeping the old one, in milliseconds. */
const RHYTHM_SLACK_MS = 50;

/**
 * The player's own trigger, so their shots go off at once and at the weapon's full rhythm, without waiting for the server.
 * The server keeps the same rhythm and decides what each shot hits.
 */
export function createTrigger() {
  let readyAt = -Infinity;
  let held = false;
  /** A click that waits for the weapon to be ready. */
  let waiting = false;

  return {
    press(now: number): void {
      held = true;
      waiting = readyAt - now <= SHOT_BUFFER * 1000;
    },
    release(): void {
      held = false;
    },
    /** Drops a click that waits, when the server will not take it either: made while down, say, or with full hands. */
    forget(): void {
      waiting = false;
    },
    /** Makes the weapon ready now, as Tumble load does in a perfect dodge. True if it was still being loaded. */
    load(now: number): boolean {
      const wasLoading = readyAt > now;
      readyAt = -Infinity;
      return wasLoading;
    },
    /** Call once a frame. Returns true when a shot goes off. `canFire` is false while dodging, downed, out of ammo and so on. */
    frame(now: number, canFire: boolean, cooldown: number): boolean {
      if (!held && !waiting) return false;
      if (!canFire || now < readyAt) return false;
      // Held down, the next shot is due exactly one cooldown after the last was due, so frames do not slow it.
      const due = now - readyAt <= RHYTHM_SLACK_MS ? readyAt : now;
      readyAt = due + cooldown * 1000;
      waiting = false;
      return true;
    },
    held: (): boolean => held,
  };
}
