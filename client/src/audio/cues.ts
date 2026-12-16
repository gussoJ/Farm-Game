import { tileCenter } from "../../../shared/field";
import type { GameEvent, Point, Slot } from "../../../shared/state";
import { KITCHEN, WELL } from "../../../shared/tuning";
import { type Placement, placeFrom } from "./mix";
import { type SoundName, SOUNDS } from "./sounds";

/** How loud the partner's actions are next to your own, even side by side. */
const PARTNER_GAIN = 0.6;
/** Seconds after the van's horn, or its leaving, before the money is heard. */
const COINS_WAIT = 0.35;
const CELEBRATION_WAIT = 0.9;

/** Who is listening, and from where. */
export interface Ears {
  readonly slot: Slot | undefined;
  readonly self: Point;
  readonly partner: Point | null;
}

export interface Cue extends Placement {
  readonly name: SoundName;
  /** Seconds before it starts. */
  readonly wait: number;
}

/** Where an event happened, or null if it has no place. Some happen to a player, wherever that player is. */
function placeOf(event: GameEvent, { slot, self, partner }: Ears): Point | null {
  switch (event.type) {
    case "shot":
    case "hit":
    case "killed":
      return event;
    case "planted":
    case "watered":
    case "harvested":
    case "eaten":
      return tileCenter(event.tile);
    case "cooking":
    case "taken":
    case "done":
    case "burnt":
      return KITCHEN.stoves[event.stove] ?? null;
    case "chopped":
      return KITCHEN.board;
    case "delivered":
      return KITCHEN.crate;
    case "refilled":
      return WELL;
    case "empty":
    case "downed":
    case "revived":
      return event.slot === slot ? self : partner;
    case "vanArrived":
    case "vanLeft":
    case "bought":
      return null;
  }
}

const centered = (name: SoundName, wait: number): Cue => ({ name, wait, gain: 1, pan: 0 });

/** Everything to play for one event. Each event has a sound of its own name, so a new one will not compile without it. */
export function cuesFor(event: GameEvent, ears: Ears): readonly Cue[] {
  const others = "slot" in event && event.slot !== ears.slot;
  const carries = SOUNDS[event.type].carries === true;
  const mine = "slot" in event && !others;
  const place = placeOf(event, ears);
  const { gain, pan } = place ? placeFrom(ears.self, place, !mine && !carries) : { gain: 1, pan: 0 };
  const cue: Cue = { name: event.type, gain: others && !carries ? gain * PARTNER_GAIN : gain, pan, wait: 0 };

  const money = "paid" in event && event.paid > 0;
  const celebrate = (event.type === "vanArrived" && event.tip > 0) || (event.type === "vanLeft" && event.raised);
  return [cue, ...(money ? [centered("coins", COINS_WAIT)] : []), ...(celebrate ? [centered("celebration", CELEBRATION_WAIT)] : [])];
}
