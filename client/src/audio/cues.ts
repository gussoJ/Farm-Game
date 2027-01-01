import { squareCenter, tileCenter } from "../../../shared/field";
import type { FindKind, GameEvent, Material, Point, Slot, Surprise, Weapon } from "../../../shared/state";
import { COMPOST_HEAP, KITCHEN, WELL, WORKBENCH } from "../../../shared/tuning";
import type { TurretMake } from "../../../shared/turrets";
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
  /** Everyone with the Pink Wobbler in hand, whose hits squeak. Left out: nobody. */
  readonly toys?: readonly Slot[];
  /** The event sets somebody's whoopee cushion off. Left out: it does not. */
  readonly cushion?: boolean;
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
    case "pricked":
    case "puffed":
    case "found":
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
    case "rattled":
    case "bloating":
    case "popped":
    case "surfaced":
    case "gnawed":
    case "burrowed":
    case "goldenSeed":
    case "sackBurst":
      return event;
    case "jammed":
      return null;
    case "composted":
      return COMPOST_HEAP;
    case "marked":
    case "stole":
    case "thrownOff":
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
    case "sown":
      return squareCenter(event.square);
    case "crafted":
      return WORKBENCH;
    case "planted":
    case "watered":
    case "harvested":
    case "eaten":
    case "fed":
    case "uprooted":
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
    case "boughtLand":
    case "boughtBlueprint":
    case "fitted":
    case "boughtGear":
    case "madeGadget":
    case "wore":
    case "chosenOrder":
    case "gifted":
      return null;
    case "clearedTile":
      return tileCenter(event.tile);
    case "gained":
    case "glued":
    case "bleeding":
    case "tagged":
    case "stuck":
    case "thrown":
    case "swung":
    case "rareDropped":
    case "rareFound":
    case "pocketed":
    case "tossed":
      return event;
  }
}

const centered = (name: SoundName, wait: number): Cue => ({ name, wait, gain: 1, pan: 0 });

const GAINED: Readonly<Record<Material, SoundName>> = { slime: "gainedSlime", feathers: "gainedFeathers", shell: "gainedShell" };
const FOUND: Readonly<Record<FindKind, SoundName>> = { branch: "foundBranch", mushrooms: "foundMushrooms", crate: "foundCrate" };
const SURPRISES: Readonly<Record<Surprise, SoundName>> = { twin: "pickTwin", giant: "pickGiant", golden: "pickGolden" };
/** Steps of a major pentatonic scale, in semitones: a streak of picks climbs it, and stays at the top after. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** How much faster each pick in a streak is played. */
const pickPitch = (note: number): number => 2 ** ((SCALE[Math.min(note, SCALE.length - 1)] ?? 0) / 12);

/** What plays on top of a pick: its surprise, or a sparkle for a fine crop. The same sparkle goes over the pour that makes a crop grow at once. */
function pickExtras(event: GameEvent, cue: Cue): readonly Cue[] {
  if (event.type === "watered" && event.grew) return [{ ...cue, name: "pickFine" }];
  if (event.type !== "harvested") return [];
  const name = event.surprise ? SURPRISES[event.surprise] : event.quality === "normal" ? null : "pickFine";
  return name ? [{ ...cue, name }] : [];
}

/** A squeak on top of whatever the Pink Wobbler hits. */
function squeakOf(event: GameEvent, cue: Cue, toys: Ears["toys"] = []): readonly Cue[] {
  const isHit = (event.type === "hit" || event.type === "killed") && event.slot !== null && toys.includes(event.slot);
  return isHit ? [{ ...cue, name: "squeak" }] : [];
}

/** The second of two different weapons in a breath: a mark of its own on top of the hit, for whoever fired and their partner alike. */
const crossedOf = (event: GameEvent, cue: Cue): readonly Cue[] => (event.type === "hit" && event.crossed ? [{ ...cue, name: "crossed", gain: 1 }] : []);

/** What each make of turret is heard as when it does its one thing. */
const TURRETS = { scarecrow: "turretShot", mortar: "turretMortar", bolt: "turretBolt", rattle: "rattled" } as const satisfies Readonly<Record<TurretMake, SoundName>>;

/** The weapons that shoot. */
type Gun = Exclude<Weapon, "wobbler">;
const SHOTS: Readonly<Record<Gun, SoundName>> = { shooter: "shot", crossbow: "shotCrossbow", mortar: "shotMortar", blunderbuss: "blunderbuss" };
/** What the hands are heard doing after each weapon's shot, and the wait each of those sounds was made for, in seconds. */
export const RELOADS: Readonly<Record<Gun, { readonly name: SoundName; readonly seconds: number }>> = {
  shooter: { name: "reloadShooter", seconds: 0.3 },
  crossbow: { name: "reloadCrossbow", seconds: 0.65 },
  mortar: { name: "reloadMortar", seconds: 1.4 },
  blunderbuss: { name: "reloadBlunderbuss", seconds: 1.1 },
};

/** The reload after a shot, played faster or slower so that it lasts exactly the `wait` of the weapon in hand. */
function reloadOf(event: GameEvent, cue: Cue, wait: number): readonly Cue[] {
  if (event.type !== "shot" || wait <= 0) return [];
  const { name, seconds } = RELOADS[event.weapon];
  return [{ ...cue, name, pitch: seconds / wait }];
}

/** Each event has a sound of its own name, so a new one will not compile without it. A few have several. */
function soundOf(event: GameEvent, { downed }: Ears): SoundName {
  switch (event.type) {
    case "shot":
      return SHOTS[event.weapon];
    case "turretShot":
      return TURRETS[event.make ?? "scarecrow"];
    case "hit":
      // A shoulder in its side: the soft wet thump of an armful on the heap.
      if (event.damage === 0) return "composted";
      if (event.armored) return "clink";
      if (event.weak) return "weakHit";
      return event.enemy === "crow" ? "crowHit" : "hit";
    case "killed":
      return KILLED[event.enemy];
    case "stole":
      return event.thief ? "harvesterStole" : "stole";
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
    case "found":
      return FOUND[event.kind];
    case "rareDropped":
      return event.drop === "ribbonCrate" ? "crateDropped" : "rareDropped";
    case "madeGadget":
      return "madeKit";
    case "gained":
      return GAINED[event.material];
    case "clearedTile":
      return event.seeds ? "clearedSeeds" : "clearedTile";
    default:
      return event.type;
  }
}

const KILLED = { slug: "killed", crow: "crowKilled", beetle: "beetleKilled", spitter: "spitterKilled", mole: "moleKilled", harvester: "harvesterKilled" } as const;

/** What is sure to follow an event, and how many seconds later. A charge or a spit can still be called off, so audio.ts plays those when they come. */
function followOf(event: GameEvent): { readonly name: SoundName; readonly wait: number } | null {
  if (event.type === "crashed" && event.flipped) return { name: "flipped", wait: FLIP_WAIT };
  if (event.type === "slammed") return { name: "opened", wait: FLIP_WAIT };
  if (event.type === "hurt" && event.stood) return { name: "perfectDodge", wait: STOOD_WAIT };
  return null;
}
/** Seconds after the hit that Last stand took: when the red ring goes out. */
const STOOD_WAIT = 0.15;
/** Seconds after a crash before it lands on its back, or after a slam before its belly opens. */
const FLIP_WAIT = 0.3;

/** Everything to play for one event. `wait` is how long a shot's weapon takes until its next, in seconds, if that is known. */
export function cuesFor(event: GameEvent, ears: Ears, wait = 0): readonly Cue[] {
  const name = soundOf(event, ears);
  const others = "slot" in event && event.slot !== ears.slot;
  const carries = SOUNDS[name].carries === true;
  const mine = "slot" in event && !others;
  const place = placeOf(event, ears);
  const { gain, pan } = place ? placeFrom(ears.self, place, !mine && !carries) : { gain: 1, pan: 0 };
  const cue: Cue = { name, gain: others && !carries ? gain * PARTNER_GAIN : gain, pan, wait: 0, ...(event.type === "harvested" && { pitch: pickPitch(event.note) }) };

  const money = "paid" in event && event.paid > 0;
  const celebrate = (event.type === "vanArrived" && event.tip > 0) || (event.type === "vanLeft" && event.raised);
  const follow = followOf(event);
  return [cue, ...squeakOf(event, cue, ears.toys), ...crossedOf(event, cue), ...(ears.cushion ? [{ ...cue, name: "whoopee" as const }] : []), ...reloadOf(event, cue, wait),...(follow ? [{ ...cue, ...follow }] : []), ...pickExtras(event, { ...cue, pitch: undefined }), ...(money ? [centered("coins", COINS_WAIT)] : []), ...(celebrate ? [centered("celebration", CELEBRATION_WAIT)] : [])];
}
