import type { Axis, MoveInput } from "../../shared/protocol";

const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD"]);

/** Tracks WASD and reports only real changes. Returns a reader for the current direction. */
export function trackMovement(onChange: (input: MoveInput) => void): () => MoveInput {
  const held = new Set<string>();
  let current: MoveInput = { x: 0, z: 0 };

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

  window.addEventListener("keydown", (event) => {
    if (event.metaKey) {
      // macOS hides key releases while Cmd is down, so a held key would stick.
      held.clear();
      update();
      return;
    }
    if (!MOVE_KEYS.has(event.code) || event.ctrlKey) return;
    held.add(event.code);
    update();
  });
  window.addEventListener("keyup", (event) => {
    held.delete(event.code);
    update();
  });
  // Key releases are lost when the window is not focused, so let go of everything.
  window.addEventListener("blur", () => {
    held.clear();
    update();
  });
  return () => current;
}
