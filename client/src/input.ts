import type { Axis, MoveInput } from "../../shared/state";

const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD"]);
const SPRINT_KEYS = new Set(["ShiftLeft", "ShiftRight"]);

/** Letters typed into a field are words, not commands. */
export function isTyping({ target }: Event): boolean {
  return (target as Partial<Element> | null)?.matches?.("input, textarea, select") === true;
}

/** Space and Enter belong to a button while it has the focus. */
export function isOnButton({ target }: Event): boolean {
  return (target as Partial<Element> | null)?.matches?.("button, a") === true;
}

/** Tracks WASD and Shift and reports only real changes, until `signal` says the game is over. */
export function trackMovement(onChange: (input: MoveInput) => void, signal: AbortSignal, onSprint: (held: boolean) => void = () => undefined) {
  const held = new Set<string>();
  let current: MoveInput = { x: 0, z: 0 };
  let sprinting = false;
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
  const updateSprint = () => {
    const next = [...SPRINT_KEYS].some((key) => held.has(key));
    if (next === sprinting) return;
    sprinting = next;
    onSprint(next);
  };
  const letGo = () => {
    held.clear();
    update();
    updateSprint();
  };

  window.addEventListener("keydown", (event) => {
    // macOS hides key releases while Cmd is down, so a held key would stick.
    if (event.metaKey || paused) {
      letGo();
      return;
    }
    const isOurs = MOVE_KEYS.has(event.code) || SPRINT_KEYS.has(event.code);
    if (!isOurs || event.ctrlKey || isTyping(event)) return;
    held.add(event.code);
    update();
    updateSprint();
  }, { signal });
  window.addEventListener("keyup", (event) => {
    held.delete(event.code);
    update();
    updateSprint();
  }, { signal });
  // Key releases are lost when the window is not focused, so let go of everything.
  window.addEventListener("blur", letGo, { signal });

  return {
    direction: () => current,
    sprinting: () => sprinting,
    /** While paused, keys do nothing and held ones are let go. */
    setPaused(next: boolean): void {
      paused = next;
      letGo();
    },
  };
}
