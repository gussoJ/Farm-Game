import type { SettingsStore } from "../settings";
import { leveled } from "./loudness";
import { isDoubled, loopChanges, makeRoom, type Placement, varyPitch, volumeCurve } from "./mix";
import { type Loop, type LoopName, LOOPS, type Sound, type SoundName, SOUNDS } from "./sounds";
import { generate, RATE } from "./synth";

/** Copies of one sound that may play at once, unless its entry says otherwise. */
export const USUAL_VOICES = 3;
/** Time constant of every fade, in seconds. Short enough to feel instant, long enough not to click. */
const FADE = 0.012;
/** Keeps the densest night fight, at full volume, about 1.4 decibels short of clipping. Measured over whole simulated nights, so no limiter is needed. */
const HEADROOM = 0.8;
const HERE: Placement = { gain: 1, pan: 0 };

interface Voice {
  readonly source: AudioBufferSourceNode;
  readonly volume: GainNode;
  readonly side: StereoPannerNode;
  readonly gain: number;
  /** When it starts, on the audio clock. */
  readonly at: number;
}

/** Too close to hear the difference, so not worth telling the audio hardware about. */
const isSameSpot = (a: Placement, b: Placement): boolean => Math.abs(a.gain - b.gain) < 0.01 && Math.abs(a.pan - b.pan) < 0.01;

async function recording(address: string): Promise<Float32Array> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  const file = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await response.arrayBuffer());
  const channels = Array.from({ length: file.numberOfChannels }, (_, index) => file.getChannelData(index));
  // One channel, because the player decides how far left or right a sound is.
  return new Float32Array(file.length).map((_, at) => channels.reduce((sum, channel) => sum + (channel[at] ?? 0), 0) / channels.length);
}

export async function load({ source, level, seconds }: Sound & Partial<Loop>): Promise<AudioBuffer> {
  const samples = typeof source === "string" ? await recording(source) : generate(source, seconds);
  const buffer = new AudioBuffer({ length: samples.length, sampleRate: RATE });
  buffer.getChannelData(0).set(leveled(samples, RATE, level));
  return buffer;
}

/** Loads every sound once. A short pause after each keeps the page responsive. */
async function loadAll(keep: (name: string, buffer: AudioBuffer) => void): Promise<void> {
  for (const [name, sound] of Object.entries<Sound>({ ...SOUNDS, ...LOOPS })) {
    try {
      keep(name, await load(sound));
    } catch (error) {
      console.error(`The sound "${name}" could not be loaded`, error);
    }
    await new Promise((resolve) => setTimeout(resolve));
  }
}

/** Plays sounds from the table. Knows nothing about the farm. `onOpen` is called once the browser allows sound. */
export function createPlayer(settings: SettingsStore, onOpen?: (context: AudioContext) => void) {
  const buffers = new Map<string, AudioBuffer>();
  const voices = new Map<SoundName, readonly Voice[]>();
  const loops = new Map<LoopName, Voice>();
  const wanted = new Map<LoopName, Placement>();
  let output: { readonly context: AudioContext; readonly effects: AudioNode } | null = null;

  function open(): AudioContext {
    const context = new AudioContext({ latencyHint: "interactive" });
    const effects = new GainNode(context, { gain: 0 });
    effects.connect(context.destination);
    settings.watch(({ effects: slider }) => {
      effects.gain.setTargetAtTime(volumeCurve(slider) * HEADROOM, context.currentTime, FADE);
    });
    context.addEventListener("statechange", syncLoops);
    output = { context, effects };
    onOpen?.(context);
    return context;
  }

  /** Browsers allow sound only after a click or key press, so nothing is opened before the first one. */
  function unlock(): void {
    if (!navigator.userActivation.hasBeenActive) return;
    const context = output?.context ?? open();
    if (context.state !== "running") void context.resume();
  }

  function start(name: SoundName | LoopName, { gain, pan, pitch }: Placement, loop: boolean, wait = 0): Voice | null {
    const buffer = buffers.get(name);
    if (!output || !buffer) return null;
    const { context, effects } = output;
    const source = new AudioBufferSourceNode(context, { buffer, loop, playbackRate: pitch ?? varyPitch(Math.random()) });
    const volume = new GainNode(context, { gain: loop ? 0 : gain });
    const side = new StereoPannerNode(context, { pan });
    if (loop) volume.gain.setTargetAtTime(gain, context.currentTime, FADE);
    source.connect(volume).connect(side).connect(effects);
    const at = context.currentTime + wait;
    source.start(at);
    return { source, volume, side, gain, at };
  }

  function stop({ source, volume }: Voice): void {
    const now = source.context.currentTime;
    volume.gain.setTargetAtTime(0, now, FADE);
    source.stop(now + FADE * 6);
  }

  function syncLoops(): void {
    const audible = output?.context.state === "running" && !document.hidden;
    const changes = loopChanges(new Set(loops.keys()), new Set(wanted.keys()), audible);
    for (const name of changes.stop) {
      const voice = loops.get(name);
      if (voice) stop(voice);
      loops.delete(name);
    }
    for (const name of changes.start) {
      const voice = start(name, wanted.get(name) ?? HERE, true);
      if (voice) loops.set(name, voice);
    }
  }

  // Kept for good: the system can pause sound again, for example during a phone call.
  for (const type of ["pointerdown", "pointerup", "keydown"]) window.addEventListener(type, unlock, { capture: true });
  document.addEventListener("visibilitychange", syncLoops);
  void loadAll((name, buffer) => {
    buffers.set(name, buffer);
    if (name in LOOPS) syncLoops();
  });

  function play(name: SoundName, placement = HERE, wait = 0): void {
    // A new output is still starting up, but will play this. One that was paused would save it all up for later.
    if (!output || (output.context.state !== "running" && output.context.currentTime > 0)) return;
    const playing = voices.get(name) ?? [];
    if (isDoubled(playing, placement.gain, output.context.currentTime + wait)) return;
    const room = makeRoom(playing.map(({ gain }) => gain), placement.gain, SOUNDS[name].voices ?? USUAL_VOICES);
    const voice = room.play ? start(name, placement, false, wait) : null;
    if (!voice) return;
    const replaced = room.stop === null ? undefined : playing[room.stop];
    if (replaced) stop(replaced);
    voices.set(name, [...playing.filter((each) => each !== replaced), voice]);
    voice.source.addEventListener("ended", () => {
      voices.set(name, (voices.get(name) ?? []).filter((each) => each !== voice));
    });
  }

  /** Safe to call every frame: a loop that is already on only moves. Null turns it off. */
  function loop(name: LoopName, placement: Placement | null): void {
    const before = wanted.get(name) ?? null;
    if (before === placement || (before && placement && isSameSpot(before, placement))) return;
    if (placement) wanted.set(name, placement);
    else wanted.delete(name);
    syncLoops();
    const voice = loops.get(name);
    if (!voice || !placement) return;
    const now = voice.source.context.currentTime;
    voice.volume.gain.setTargetAtTime(placement.gain, now, FADE);
    voice.side.pan.setTargetAtTime(placement.pan, now, FADE);
  }

  return { play, loop };
}
