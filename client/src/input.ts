import type { Axis, MoveInput } from "../../shared/state";

const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD"]);

/** Letters typed into a field are words, not commands. */
export function isTyping({ target }: Event): boolean {
  return (target as Partial<Element> | null)?.matches?.("input, textarea, select") === true;
}

/** Space and Enter belong to a button while it has the focus. */
export function isOnButton({ target }: Event): boolean {
  return (target as Partial<Element> | null)?.matches?.("button, a") === true;
}

/** Tracks WASD and reports only real changes, until `signal` says the game is over. */
export function trackMovement(onChange: (input: MoveInput) => void, signal: AbortSignal) {
  const held = new Set<string>();
  let current: MoveInput = { x: 0, z: 0 };
  let paused = false;

  const axis = (negative: string, positive: string): Axis => {
    if (held.has(negative) === held.has(positive)) return 0;
    return held.has(positive) ? 1 : -1;
  };
  const update = () => {
    const next = { x: axis("KeyA", "KeyD"), z: axis("KeyW", "KeyS") };
    if (next.x === current.x && next.z === current.z) return;
    current = next;
    onChange(next);
  };
  const letGo = () => {
    held.clear();
    update();
  };

  window.addEventListener("keydown", (event) => {
    // macOS hides key releases while Cmd is down, so a held key would stick.
    if (event.metaKey || paused) {
      letGo();
      return;
    }
    if (!MOVE_KEYS.has(event.code) || event.ctrlKey || isTyping(event)) return;
    held.add(event.code);
    update();
  }, { signal });
  window.addEventListener("keyup", (event) => {
    held.delete(event.code);
    update();
  }, { signal });
  // Key releases are lost when the window is not focused, so let go of everything.
  window.addEventListener("blur", letGo, { signal });

  return {
    direction: () => current,
    /** While paused, keys do nothing and held ones are let go. */
    setPaused(next: boolean): void {
      paused = next;
      letGo();
    },
  };
}
