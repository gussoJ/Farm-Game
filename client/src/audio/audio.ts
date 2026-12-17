import type { Crow, GameEvent, Phase, Player, Point, Pot, Slot, Slug } from "../../../shared/state";
import type { SettingsStore } from "../settings";
import type { Phase2Event } from "../scene/phase2";
import { cuesFor, phase2Sound } from "./cues";
import { createFootsteps } from "./footsteps";
import { kitchenLoops, smoothed } from "./kitchen";
import { placeFrom } from "./mix";
import { createMusic } from "./music";
import { calling, nightLoops } from "./night";
import { createPlayer } from "./player";
import { isLow } from "../ui/health";
import { LOOPS, type LoopName, type SoundName, SOUNDS } from "./sounds";

/** Dusk begins as the van drives off, so its bell lets that pass first, in seconds. */
const DUSK_BELL_WAIT = 1.4;
/** Time between heartbeats while hurt badly, in milliseconds. */
const HEARTBEAT_MS = 900;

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
  let pots: readonly (Pot | null)[] = [];
  let flock: readonly Crow[] = [];
  let wasWinded = false;
  let lastBeat = -Infinity;
  const setLoops = (loops: Partial<Record<LoopName, Point | null>>) => {
    for (const [name, at] of Object.entries(loops) as [LoopName, Point | null][]) {
      player.loop(name, at && placeFrom(self, at, LOOPS[name].carries !== true));
    }
  };

  listenToButtons(player.play);

  return {
    /** Plays what just happened on the farm. */
    react(event: GameEvent, slot: Slot | undefined, players: readonly Player[]): void {
      const downed = players.filter(({ hp }) => hp === 0).map((each) => each.slot);
      for (const { name, wait, ...placement } of cuesFor(event, { slot, self, partner, downed })) player.play(name, placement, wait);
    },

    /** Plays a phase 2 event where it happened. */
    reactPhase2(event: Phase2Event): void {
      const name = phase2Sound(event);
      const at = "x" in event ? event : null;
      player.play(name, at ? placeFrom(self, at, SOUNDS[name].carries !== true) : undefined);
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

    /** Call every frame. Crows call as they come in, beat their wings close by, and slugs can be heard chewing on a wall. */
    setNight(slugs: readonly Slug[], crows: readonly Crow[]): void {
      for (const crow of calling(flock, crows)) player.play("crowCall", placeFrom(self, crow, true));
      flock = crows;
      setLoops(nightLoops(slugs, crows, self));
    },

    /** Silences the kitchen and the night, and forgets the farm, so the next one starts fresh. */
    leave(): void {
      this.setKitchen([], []);
      this.setNight([], []);
      phase = null;
      partner = null;
      music.setPhase(null);
    },

    /** Call every frame with where both players are. Also makes your footsteps, scuffed when you sprint, a puff when your stamina runs out, and a heartbeat while badly hurt. */
    listenAt(you: Point & { readonly downed: boolean; readonly sprinting?: boolean; readonly stamina?: number; readonly hp?: number }, other: Point | null): void {
      self = you;
      partner = other;
      const landed = step(you);
      if (landed && !you.downed) player.play(landed);
      if (landed && you.sprinting && !you.downed) player.play("stepSprint");
      const winded = you.stamina !== undefined && you.stamina <= 0;
      if (winded && !wasWinded) player.play("winded");
      wasWinded = winded;
      const now = performance.now();
      if (you.hp !== undefined && isLow(you.hp) && now - lastBeat > HEARTBEAT_MS) {
        player.play("heartbeat");
        lastBeat = now;
      }
    },
  };
}

export type GameAudio = ReturnType<typeof createAudio>;
