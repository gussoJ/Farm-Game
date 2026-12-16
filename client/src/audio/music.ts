import type { Phase } from "../../../shared/state";
import type { SettingsStore } from "../settings";
import { volumeCurve } from "./mix";

type Track = "calm" | "tense";

/**
 * No music yet. The owner picks it. Put each file in client/public/assets/music and write its address here, for example
 *   calm: "/assets/music/morning-fields.ogg",
 * It then loops, follows the music volume, and crossfades at dusk and again at dawn.
 */
const TRACKS: Readonly<Record<Track, string | null>> = { calm: null, tense: null };

/** Time constant of the change from one track to the other, in seconds. It is all but done after three of these. */
const CROSSFADE = 1.5;

const trackFor = (phase: Phase): Track => (phase === "dusk" || phase === "night" ? "tense" : "calm");

export function createMusic(settings: SettingsStore) {
  let playing: readonly { readonly track: Track; readonly gain: GainNode }[] = [];
  let phase: Phase | null = null;

  function crossfade(): void {
    for (const { track, gain } of playing) {
      const heard = phase !== null && trackFor(phase) === track && !document.hidden;
      gain.gain.setTargetAtTime(heard ? 1 : 0, gain.context.currentTime, CROSSFADE);
    }
  }

  function play(context: AudioContext, address: string, volume: AudioNode): GainNode {
    const mediaElement = new Audio(address);
    mediaElement.loop = true;
    const gain = new GainNode(context, { gain: 0 });
    new MediaElementAudioSourceNode(context, { mediaElement }).connect(gain).connect(volume);
    mediaElement.play().catch((error: unknown) => {
      console.error(`The music "${address}" could not be played`, error);
    });
    return gain;
  }

  /** Starts both tracks, silent until their phase. Called once the browser allows sound. */
  function open(context: AudioContext): void {
    const volume = new GainNode(context, { gain: 0 });
    volume.connect(context.destination);
    settings.watch(({ music }) => {
      volume.gain.setTargetAtTime(volumeCurve(music), context.currentTime, CROSSFADE / 10);
    });
    playing = (["calm", "tense"] as const).flatMap((track) => {
      const address = TRACKS[track];
      return address === null ? [] : [{ track, gain: play(context, address, volume) }];
    });
    crossfade();
  }

  /** Null means no farm is open, and then nothing plays. */
  function setPhase(next: Phase | null): void {
    if (next === phase) return;
    phase = next;
    crossfade();
  }

  document.addEventListener("visibilitychange", crossfade);
  return { open, setPhase };
}
