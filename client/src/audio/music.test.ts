import { beforeEach, expect, test, vi } from "vitest";
import { createSettings } from "../settings";
import { createMusic, type Track } from "./music";

class FakeGain {
  readonly gain = { setTargetAtTime: vi.fn() };
  connect = <T,>(next: T): T => next;
}

/** Everything the music did, in order: which track started over, and how loud each is meant to be now. */
function setUp() {
  const started: Track[] = [];
  const outputs = new Map<Track, FakeGain>();
  const music = createMusic(createSettings({ getItem: () => null, setItem: vi.fn() }), (_, track, output) => {
    outputs.set(track, output as unknown as FakeGain);
    return { startOver: () => started.push(track) };
  });
  const heard = (track: Track) => outputs.get(track)?.gain.setTargetAtTime.mock.lastCall?.[0] as number;
  return { music, started, heard, context: { currentTime: 0, destination: {} } as AudioContext };
}

beforeEach(() => {
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("GainNode", FakeGain);
});

test("the day has one track and dusk and night share another, each from its start", () => {
  const { music, started, heard, context } = setUp();
  music.open(context);
  for (const phase of ["morning", "day"] as const) music.setPhase(phase);
  expect(started).toEqual(["calm"]);
  expect([heard("calm"), heard("tense")]).toEqual([1, 0]);

  for (const phase of ["dusk", "night"] as const) music.setPhase(phase);
  expect(started).toEqual(["calm", "tense"]);
  expect([heard("calm"), heard("tense")]).toEqual([0, 1]);

  music.setPhase("morning");
  expect(started).toEqual(["calm", "tense", "calm"]);
});

test("a farm that was opened before sound was allowed still gets its music", () => {
  const { music, started, heard, context } = setUp();
  music.setPhase("night");
  expect(started).toEqual([]);

  music.open(context);

  expect(started).toEqual(["tense"]);
  expect(heard("tense")).toBe(1);
});

test("nothing is heard once the farm is left, or while the tab is hidden", () => {
  const { music, started, heard, context } = setUp();
  music.open(context);
  music.setPhase("day");

  Object.assign(document, { hidden: true });
  document.dispatchEvent(new Event("visibilitychange"));
  expect(heard("calm")).toBe(0);
  Object.assign(document, { hidden: false });
  document.dispatchEvent(new Event("visibilitychange"));
  expect(heard("calm")).toBe(1);
  expect(started).toEqual(["calm"]);

  music.setPhase(null);
  expect([heard("calm"), heard("tense")]).toEqual([0, 0]);
});
