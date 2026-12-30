import type { View } from "../../../shared/snapshot";
import type { GameEvent, Slot } from "../../../shared/state";
import { element } from "./elements";

type Hurt = Extract<GameEvent, { type: "hurt" }>;

const GONE_MS = 420;
/** Share of that time the edge stays at full strength, or a glance at the pest would miss it. */
const HELD = 0.25;

/** The side of the screen a blow came from, as a direction of length 1. Right is x, down is y. */
export function cameFrom({ by, angle, x, z }: Hurt, view: Pick<View, "beetles">): { readonly x: number; readonly y: number } {
  // A slam goes out all around the beetle, so only its place tells the side. Every other blow travels along its angle, and its pest may have run past by now.
  const slammer = view.beetles.find(({ id, act }) => id === by && act === "open");
  const from = slammer ? Math.atan2(slammer.z - z, slammer.x - x) : angle + Math.PI;
  return { x: Math.cos(from), y: Math.sin(from) };
}

/** Red along the side of the screen a hit on this player came from, for under half a second. */
export function createHurtEdge(): (event: GameEvent, view: View, self: Slot) => void {
  const edge = element("#hurt-edge", HTMLElement);
  let fading: Animation | undefined;
  return (event, view, self) => {
    if (event.type !== "hurt" || event.slot !== self) return;
    const side = cameFrom(event, view);
    edge.style.setProperty("--x", side.x.toFixed(2));
    edge.style.setProperty("--y", side.y.toFixed(2));
    fading?.cancel();
    // Not play(): nothing here moves, so it stays for a player who asked for less motion.
    fading = edge.animate([{ opacity: 1 }, { opacity: 1, offset: HELD }, { opacity: 0 }], GONE_MS);
  };
}
