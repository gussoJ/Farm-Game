import { tileCenter } from "../../../shared/field";
import type { GameEvent, Phase, Point, Slot } from "../../../shared/state";
import { WELL } from "../../../shared/tuning";
import type { SettingsStore } from "../settings";
import { createFootsteps } from "./footsteps";
import { type Placement, placeFrom } from "./mix";
import { createMusic } from "./music";
import { createPlayer } from "./player";
import { type LoopName, type SoundName, SOUNDS } from "./sounds";

/** How loud the partner's actions are next to your own, even side by side. */
const PARTNER_GAIN = 0.6;

/** The enabled button a pointer is on, if any. */
function buttonAt(target: EventTarget | null): HTMLButtonElement | null {
  const button = target instanceof Element ? target.closest("button") : null;
  return button?.disabled ? null : button;
}

/** Gives every button in the page a sound, including ones added later. */
function listenToButtons(play: (name: SoundName) => void): void {
  let hovered: HTMLButtonElement | null = null;
  document.addEventListener("pointerover", ({ target, pointerType }) => {
    const button = buttonAt(target);
    if (button && button !== hovered && pointerType === "mouse") play("hover");
    hovered = button;
  });
  document.addEventListener("pointerdown", ({ target }) => {
    if (buttonAt(target)) play("press");
  });
  document.addEventListener("click", ({ target, detail }) => {
    // No clicks counted means the keyboard pressed it, so no pointer went down.
    if (detail === 0 && buttonAt(target)) play("press");
  });
}

export function createAudio(settings: SettingsStore) {
  const music = createMusic(settings);
  const player = createPlayer(settings, music.open);
  const step = createFootsteps();
  let self: Point = { x: 0, z: 0 };
  let partner: Point | null = null;
  let phase: Phase | null = null;

  const placed = (at: Point | null | undefined, fades = true): Placement | undefined =>
    at ? placeFrom(self, at, fades) : undefined;

  /** Where an event happened. The ones without a place happen to a player. */
  function placeOf(event: GameEvent, mine: boolean): Point | null {
    if ("x" in event) return event;
    if ("tile" in event) return tileCenter(event.tile);
    if (event.type === "refilled") return WELL;
    return mine ? self : partner;
  }

  listenToButtons(player.play);

  return {
    /** Every game event has a sound of the same name, so a new event will not compile until it has one too. */
    react(event: GameEvent, selfSlot: Slot | undefined): void {
      const mine = "slot" in event && event.slot === selfSlot;
      const clear = mine || SOUNDS[event.type].carries === true;
      const spot = placed(placeOf(event, mine), !clear);
      const partners = "slot" in event && !clear;
      player.play(event.type, spot && partners ? { ...spot, gain: spot.gain * PARTNER_GAIN } : spot);
    },

    /** Call whenever the phase is known. Plays only when it changes, so joining mid-night is quiet. */
    setPhase(next: Phase): void {
      if (phase !== null && next !== phase && next !== "day") player.play(next);
      phase = next;
      music.setPhase(next);
    },

    /** Plays one sound by name. Give a place for something that happens out on the farm. */
    ui(name: SoundName, at?: Point): void {
      player.play(name, placed(at, SOUNDS[name].carries !== true));
    },

    /** Starts or stops a loop. Safe to call every frame, and with a place it follows the player around. */
    loop(name: LoopName, on: boolean, at?: Point): void {
      player.loop(name, on, placed(at));
    },

    /** Call every frame with where both players are. Also makes your footsteps. */
    listenAt(you: Point & { readonly downed: boolean }, other: Point | null): void {
      self = you;
      partner = other;
      const landed = step(you);
      if (landed && !you.downed) player.play(landed);
    },
  };
}

export type GameAudio = ReturnType<typeof createAudio>;
