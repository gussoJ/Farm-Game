import type { Phase } from "../../../shared/state";
import type { SettingsStore } from "../settings";
import { volumeCurve } from "./mix";

export type Track = "calm" | "tense";

interface Deck {
  /** Plays from the beginning, whatever it was doing. */
  readonly startOver: () => void;
}

/** Picked by the owner. Where they come from is on the credits screen and in docs/PROGRESS.md. */
const DAY = { address: "/assets/music/day.m4a", seconds: 48 } as const;
const NIGHT = "/assets/music/night.m4a";

/** Time constant of the change from one track to the other, in seconds. It is all but done after three of these. */
const CROSSFADE = 1.5;
/** How loud the music is with its slider all the way up. Keeps it below the sounds that mean something. */
const LEVEL = 0.35;

const trackFor = (phase: Phase): Track => (phase === "dusk" || phase === "night" ? "tense" : "calm");

const complain = (address: string) => (error: unknown) => {
  console.error(`The music "${address}" could not be played`, error);
};

/** Short, and repeats many times a day, so it is kept in memory and goes around exactly on the beat. */
function playRound(context: AudioContext, output: AudioNode): Deck {
  let round: AudioBufferSourceNode | null = null;
  let buffer: AudioBuffer | null = null;
  let isWanted = false;

  function startOver(): void {
    isWanted = true;
    if (!buffer) return;
    round?.stop();
    // The file is a little longer than one round. What is left over is silence.
    round = new AudioBufferSourceNode(context, { buffer, loop: true, loopEnd: DAY.seconds });
    round.connect(output);
    round.start();
  }

  async function load(): Promise<void> {
    const response = await fetch(DAY.address);
    if (!response.ok) throw new Error(`The server answered ${response.status}`);
    buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (isWanted) startOver();
  }
  load().catch(complain(DAY.address));
  return { startOver };
}

/** As long as most nights, so it is streamed. It fades out at its end, so the gap before it repeats is not heard. */
function playStream(context: AudioContext, output: AudioNode): Deck {
  const mediaElement = new Audio(NIGHT);
  mediaElement.loop = true;
  new MediaElementAudioSourceNode(context, { mediaElement }).connect(output);
  return {
    startOver: () => {
      mediaElement.currentTime = 0;
      mediaElement.play().catch(complain(NIGHT));
    },
  };
}

type OpenDeck = (context: AudioContext, track: Track, output: GainNode) => Deck;
const openDeck: OpenDeck = (context, track, output) => (track === "calm" ? playRound : playStream)(context, output);

/** A calm track by day and a tense one from dusk to dawn. */
export function createMusic(settings: SettingsStore, open: OpenDeck = openDeck) {
  let decks: readonly (Deck & { readonly track: Track; readonly gain: GainNode; readonly context: AudioContext })[] = [];
  let phase: Phase | null = null;

  function crossfade(): void {
    for (const { track, gain, context } of decks) {
      const isHeard = phase !== null && trackFor(phase) === track && !document.hidden;
      gain.gain.setTargetAtTime(isHeard ? 1 : 0, context.currentTime, CROSSFADE);
    }
  }

  function startOver(track: Track): void {
    decks.find((deck) => deck.track === track)?.startOver();
  }

  document.addEventListener("visibilitychange", crossfade);
  return {
    /** Gets both tracks ready. Called once the browser allows sound. */
    open: (context: AudioContext): void => {
      const volume = new GainNode(context, { gain: 0 });
      volume.connect(context.destination);
      settings.watch(({ music }) => {
        volume.gain.setTargetAtTime(volumeCurve(music) * LEVEL, context.currentTime, CROSSFADE / 10);
      });
      decks = (["calm", "tense"] as const).map((track) => {
        const gain = new GainNode(context, { gain: 0 });
        gain.connect(volume);
        return { track, gain, context, ...open(context, track, gain) };
      });
      if (phase) startOver(trackFor(phase));
      crossfade();
    },

    /** Null means no farm is open, and then nothing plays. */
    setPhase(next: Phase | null): void {
      if (next === phase) return;
      const before = phase && trackFor(phase);
      phase = next;
      if (next && trackFor(next) !== before) startOver(trackFor(next));
      crossfade();
    },
  };
}
