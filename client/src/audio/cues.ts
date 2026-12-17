import { squareCenter, tileCenter } from "../../../shared/field";
import type { GameEvent, Point, Slot, Weapon } from "../../../shared/state";
import { BEETLE, KITCHEN, SPITTER, WELL, WORKBENCH } from "../../../shared/tuning";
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
  /** Everyone who is down. */
  readonly downed: readonly Slot[];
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
    case "turretShot":
    case "burst":
    case "blocked":
    case "pinged":
    case "windup":
    case "lunged":
    case "dived":
    case "dropped":
    case "staggered":
    case "finish":
    case "ricochet":
    case "scraped":
    case "crashed":
    case "raised":
    case "slammed":
    case "swelled":
    case "splashed":
    case "called":
      return event;
    case "jammed":
      return null;
    case "marked":
    case "stole":
      return tileCenter(event.tile);
    case "hurt":
      return event.slot === slot ? self : partner;
    case "perfectDodge":
      return event.slot === slot ? self : partner;
    case "interrupted":
    case "escaped":
    case "nightKind":
    case "waveComing":
    case "waveCame":
      return null;
    case "placed":
    case "pickedUp":
    case "repaired":
    case "broken":
    case "sprinkled":
      return squareCenter(event.square);
    case "crafted":
      return WORKBENCH;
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
    case "rolled":
      return event.slot === slot ? self : partner;
    case "vanArrived":
    case "vanLeft":
    case "bellRung":
    case "bought":
    case "boughtTech":
      return null;
  }
}

const centered = (name: SoundName, wait: number): Cue => ({ name, wait, gain: 1, pan: 0 });

const SHOTS: Readonly<Record<Weapon, SoundName>> = { shooter: "shot", crossbow: "shotCrossbow", mortar: "shotMortar", blunderbuss: "blunderbuss" };

/** Each event has a sound of its own name, so a new one will not compile without it. A few have several. */
function soundOf(event: GameEvent, { downed }: Ears): SoundName {
  switch (event.type) {
    case "shot":
      return SHOTS[event.weapon];
    case "hit":
      if (event.armored) return "clink";
      if (event.weak) return "weakHit";
      return event.enemy === "crow" ? "crowHit" : "hit";
    case "killed":
      return KILLED[event.enemy];
    case "scraped":
      return "scrape";
    case "raised":
      return "raise";
    case "swelled":
      return "swell";
    case "splashed":
      return event.kind === "clod" ? "clods" : "splashed";
    // A glob gums up a turret's works with a dull clank.
    case "jammed":
      return "clink";
    case "called":
      return "queenCall";
    // A seed off wood or stone: the same small tink as off a shell.
    case "blocked":
      return "clink";
    case "pinged":
      return event.kind === "enemy" || downed.includes(event.slot) ? "pingedDanger" : "pinged";
    default:
      return event.type;
  }
}

const KILLED = { slug: "killed", crow: "crowKilled", beetle: "beetleKilled", spitter: "spitterKilled" } as const;

/** What follows an attack's warning when it lands, and how many seconds later, in the rules' own time. */
function followOf(event: GameEvent): { readonly name: SoundName; readonly wait: number } | null {
  if (event.type === "scraped") return { name: "charge", wait: BEETLE.scrapeSeconds };
  if (event.type === "swelled") return { name: "spat", wait: SPITTER.swellSeconds };
  if (event.type === "crashed" && event.flipped) return { name: "flipped", wait: FLIP_WAIT };
  if (event.type === "slammed") return { name: "opened", wait: FLIP_WAIT };
  return null;
}
/** Seconds after a crash before it lands on its back, or after a slam before its belly opens. */
const FLIP_WAIT = 0.3;

/** Everything to play for one event. */
export function cuesFor(event: GameEvent, ears: Ears): readonly Cue[] {
  const name = soundOf(event, ears);
  const others = "slot" in event && event.slot !== ears.slot;
  const carries = SOUNDS[name].carries === true;
  const mine = "slot" in event && !others;
  const place = placeOf(event, ears);
  const { gain, pan } = place ? placeFrom(ears.self, place, !mine && !carries) : { gain: 1, pan: 0 };
  const cue: Cue = { name, gain: others && !carries ? gain * PARTNER_GAIN : gain, pan, wait: 0 };

  const money = "paid" in event && event.paid > 0;
  const celebrate = (event.type === "vanArrived" && event.tip > 0) || (event.type === "vanLeft" && event.raised);
  const follow = followOf(event);
  return [cue, ...(follow ? [{ ...cue, ...follow }] : []), ...(money ? [centered("coins", COINS_WAIT)] : []), ...(celebrate ? [centered("celebration", CELEBRATION_WAIT)] : [])];
}
