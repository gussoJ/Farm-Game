import type { ExtraId } from "../../../shared/looks";
import type { View } from "../../../shared/snapshot";
import type { GameEvent, Phase, Player, Point, Pot, Slot } from "../../../shared/state";
import type { SettingsStore } from "../settings";
import { cuesFor } from "./cues";
import { createFootsteps } from "./footsteps";
import { kitchenLoops, smoothed } from "./kitchen";
import { inTurn, placeFrom, type Turn } from "./mix";
import { createMusic } from "./music";
import { createNightEars, nightLoops } from "./night";
import { createPlayer } from "./player";
import { LOOPS, type LoopName, type SoundName, SOUNDS } from "./sounds";
import { createWornSounds } from "./wornSounds";

/** Dusk begins as the van drives off, so its bell lets that pass first, in seconds. */
const DUSK_BELL_WAIT = 1.4;
/** Time between heartbeats while hurt badly, in milliseconds. */
const HEARTBEAT_MS = 900;
/** A row of crops picked together plays its notes one after another, this far apart, in seconds, not as one loud chord. */
const ROW_NOTE_STEP = 0.08;
/** The peg leg's squeak is the toy's own, softer than when it hits something. */
const PEG = { gain: 0.45, pan: 0 } as const;

/** What the night's sounds are made from. */
type Night = Pick<View, "slugs" | "crows" | "beetles" | "lobs" | "moles" | "harvesters">;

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
  const worn = createWornSounds();
  let self: Point = { x: 0, z: 0 };
  let partner: Point | null = null;
  let phase: Phase | null = null;
  let pots: readonly (Pot | null)[] = [];
  const ears = createNightEars();
  let wasWinded = false;
  let lastBeat = -Infinity;
  let pick: Turn | null = null;
  const setLoops = (loops: Partial<Record<LoopName, Point | null>>) => {
    for (const [name, at] of Object.entries(loops) as [LoopName, Point | null][]) {
      player.loop(name, at && placeFrom(self, at, LOOPS[name].carries !== true));
    }
  };

  listenToButtons(player.play);

  return {
    /** Plays what just happened on the farm. `reload` is how long a shot's weapon takes until its next, in seconds, so its reload is heard for exactly that long. */
    react(event: GameEvent, slot: Slot | undefined, players: readonly Player[], reload = 0): void {
      const downed = players.filter(({ hp }) => hp === 0).map((each) => each.slot);
      const toys = players.filter(({ tool }) => tool === "wobbler").map((each) => each.slot);
      if (event.type === "harvested") pick = inTurn(pick, performance.now());
      const later = event.type === "harvested" && pick ? pick.turn * ROW_NOTE_STEP : 0;
      for (const { name, wait, ...placement } of cuesFor(event, { slot, self, partner, downed, toys, cushion: worn.goesOff(event, players, performance.now()) }, reload)) player.play(name, placement, wait + later);
    },

    /** Call whenever the phase is known. Plays only when it changes, so joining in the middle of a night is quiet. */
    setPhase(next: Phase): void {
      if (next === phase) return;
      if (phase !== null && next !== "day") player.play(next, undefined, next === "dusk" ? DUSK_BELL_WAIT : 0);
      phase = next;
      music.setPhase(next);
    },

    /** Plays one sound by name, for things that happen on this screen and not out on the farm. */
    ui(name: SoundName): void {
      player.play(name);
    },

    /** Call every frame. Keeps the chopping, sizzling and alarm loops in step with the stoves and both players. */
    setKitchen(stoves: readonly (Pot | null)[], players: readonly Player[]): void {
      pots = smoothed(pots, stoves);
      setLoops(kitchenLoops(pots, players));
    },

    /** Call every frame, with null while the farm stands still. Crows call as they come in, beat their wings close by, slugs chew on a wall, a mole digs under the soil, and a charge or a spit is heard as it happens. */
    setNight(farm: Night | null): void {
      for (const { name, at } of ears.hear(farm)) player.play(name, placeFrom(self, at, SOUNDS[name].carries !== true));
      setLoops(nightLoops(farm?.slugs ?? [], farm?.crows ?? [], farm?.moles ?? [], self));
    },

    /** Silences the kitchen and the night, and forgets the farm, so the next one starts fresh. */
    leave(): void {
      this.setKitchen([], []);
      this.setNight(null);
      ears.forget();
      phase = null;
      partner = null;
      music.setPhase(null);
    },

    /** Call every frame with where both players are. Also makes your footsteps, scuffed when you sprint, a peg leg's squeak, a puff when your stamina runs out, and a heartbeat while badly hurt. */
    listenAt(you: Point & { readonly downed: boolean; readonly sprinting?: boolean; readonly stamina?: number; readonly isLow?: boolean; readonly extra?: ExtraId | null }, other: Point | null): void {
      self = you;
      partner = other;
      const landed = step(you);
      if (landed && !you.downed) player.play(landed);
      if (landed && !you.downed && worn.squeaksAt(you.extra ?? null)) player.play("squeak", PEG);
      if (landed && you.sprinting && !you.downed) player.play("stepSprint");
      const winded = you.stamina !== undefined && you.stamina <= 0;
      if (winded && !wasWinded) player.play("winded");
      wasWinded = winded;
      const now = performance.now();
      if (you.isLow && now - lastBeat > HEARTBEAT_MS) {
        player.play("heartbeat");
        lastBeat = now;
      }
    },
  };
}

export type GameAudio = ReturnType<typeof createAudio>;
